import { describe, expect, it } from 'vitest';
import sample from '../data/sampleFamily.json';
import type { Id, Relationship } from '../model/types';
import { parseTreeFile } from '../model/validate';
import { visibleLines } from '../model/visibility';
import { treeEdgesFor } from './treeEdges';

const { people, relationships } = parseTreeFile(sample).family;
const nameOf = (id: Id) => people.find((person) => person.id === id)?.name ?? id;
const edges = (lines: Relationship[]) => treeEdgesFor(lines, nameOf).edges;

describe('treeEdgesFor', () => {
  it('describes every line in the example', () => {
    expect(edges(relationships).map(({ label }) => label)).toEqual([
      'Rose and Sam are partners',
      "Rose and Sam are Anna's parents",
      "Rose and Sam are Ben's parents",
      'Anna and David are partners',
      "Anna and David are Leo's parents",
      'Tom and Anna used to be partners',
      "Tom and Anna are Maya's parents",
      'Ben and Priya are partners',
      "Ben and Priya are Noah's parents",
      "David is Zoe's parent",
    ]);
  });

  it('has a different id for every part', () => {
    for (const lines of [relationships, visibleLines(relationships, new Set(), ['partner'])]) {
      const ids = edges(lines).map(({ id }) => id);
      expect(new Set(ids).size).toBe(ids.length);
    }
  });

  it('stands for both parents, or just the one', () => {
    const find = (childId: Id) => edges(relationships).find((edge) => edge.childId === childId)!;
    expect(find('leo').pairs).toEqual([['anna', 'leo'], ['david', 'leo']]);
    expect(find('zoe').pairs).toEqual([['david', 'zoe']]);
  });

  it('offers every child of one parent on the line they share', () => {
    const lines = visibleLines(relationships, new Set(['sam']), []);
    const shared = edges(lines).find((edge) => edge.id === 'children of rose')!;
    expect(shared).toMatchObject({ pairs: [['rose', 'anna'], ['rose', 'ben']], isFocusable: false });
    expect(shared.label).toBe('Rose is the parent of Anna and Ben');
  });

  it('lists the pairs in a bracket of several siblings', () => {
    const full = (a: Id, b: Id): Relationship => ({ id: `${a}~${b}`, type: 'sibling', a, b, kind: 'full' });
    expect(edges([full('rose', 'sam'), full('sam', 'jo')])).toMatchObject([
      { label: 'Rose, Sam and Jo are siblings', line: 'full', pairs: [['rose', 'sam'], ['sam', 'jo']] },
    ]);
  });
});
