import { describe, expect, it } from 'vitest';
import sample from '../data/sampleFamily.json';
import type { Id, Relationship } from '../model/types';
import { parseTreeFile } from '../model/validate';
import { generationsOf } from './generations';

const parent = (parentId: Id, childId: Id): Relationship => ({ id: `${parentId}>${childId}`, type: 'parent', parentId, childId });
const partner = (a: Id, b: Id): Relationship => ({ id: `${a}=${b}`, type: 'partner', a, b, status: 'separated' });
const sibling = (a: Id, b: Id): Relationship => ({ id: `${a}~${b}`, type: 'sibling', a, b, kind: 'step' });

function levels(...relationships: Relationship[]) {
  const result = Object.fromEntries(generationsOf({ people: [], groups: [], relationships }));
  // The order in the file must never matter.
  expect(Object.fromEntries(generationsOf({ people: [], groups: [], relationships: [...relationships].reverse() }))).toEqual(result);
  return result;
}

describe('generationsOf', () => {
  it('works on the example family', () => {
    expect(Object.fromEntries(generationsOf(parseTreeFile(sample).family))).toEqual({
      ...{ rose: 1, sam: 1 },
      ...{ anna: 2, david: 2, tom: 2, ben: 2, priya: 2 },
      ...{ maya: 3, leo: 3, zoe: 3, noah: 3 },
    });
  });

  it('puts partners and siblings on one level', () => {
    expect(levels(partner('a', 'b'), sibling('b', 'c'))).toEqual({ a: 1, b: 1, c: 1 });
  });

  it('places parents-in-law next to the parents, however far down the family they join', () => {
    expect(levels(parent('great', 'gran'), parent('gran', 'mom'), partner('mom', 'dad'), parent('grandad', 'dad'))).toEqual({
      great: 1,
      gran: 2,
      grandad: 2,
      mom: 3,
      dad: 3,
    });
  });

  it('numbers unconnected families separately', () => {
    expect(levels(parent('a', 'b'), parent('b', 'c'), parent('x', 'y'))).toEqual({ a: 1, b: 2, c: 3, x: 1, y: 2 });
  });

  it('puts a child below the younger parent when the parents are from different generations', () => {
    expect(levels(parent('gran', 'mom'), parent('gran', 'kid'), parent('mom', 'kid'))).toEqual({ gran: 1, mom: 2, kid: 3 });
  });

  it('survives loops and contradictions', () => {
    const loop = levels(parent('a', 'b'), parent('b', 'c'), parent('c', 'a'));
    expect(Object.keys(loop).sort()).toEqual(['a', 'b', 'c']);
    expect(Math.min(...Object.values(loop))).toBe(1);
    expect(levels(parent('a', 'b'), parent('b', 'a'))).toBeDefined();
    // Parent lines count for more than the others.
    expect(levels(parent('a', 'b'), partner('a', 'b'), sibling('a', 'b'))).toEqual({ a: 1, b: 2 });
  });

  it('copes with a very long line of ancestors', () => {
    const chain = Array.from({ length: 500 }, (_, i) => parent(`p${i}`, `p${i + 1}`));
    expect(levels(...chain).p500).toBe(501);
  });
});
