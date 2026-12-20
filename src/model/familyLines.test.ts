import { describe, expect, it } from 'vitest';
import sample from '../data/sampleFamily.json';
import { familiesFrom, siblingLinesToDraw } from './familyLines';
import type { Id, Relationship, SiblingRelationship } from './types';
import { parseTreeFile } from './validate';
import { visibleLines } from './visibility';

const parent = (parentId: Id, childId: Id): Relationship => ({ id: `${parentId}>${childId}`, type: 'parent', parentId, childId });
const partner = (a: Id, b: Id, status: 'current' | 'separated' = 'current'): Relationship => ({ id: `${a}=${b}`, type: 'partner', a, b, status });
const sibling = (a: Id, b: Id, kind: SiblingRelationship['kind']): Relationship => ({ id: `${a}~${b}`, type: 'sibling', a, b, kind });

const example = parseTreeFile(sample).family.relationships;
const drawn = (...relationships: Relationship[]) => siblingLinesToDraw(relationships).map(({ id }) => id);
const short = (relationships: Relationship[]) =>
  familiesFrom(relationships).map((family) =>
    family.kind === 'siblings'
      ? family.siblingIds.join('~')
      : `${family.id}: ${family.branches.map(({ childId }) => childId).join()}`,
  );

describe('siblingLinesToDraw', () => {
  const both = [parent('mom', 'a'), parent('dad', 'a'), parent('mom', 'b'), parent('dad', 'b')];

  it('skips full siblings only when they have the same parents', () => {
    expect(drawn(...both, sibling('a', 'b', 'full'))).toEqual([]);
    expect(drawn(parent('mom', 'a'), parent('mom', 'b'), sibling('a', 'b', 'full'))).toEqual([]);
    expect(drawn(...both.slice(0, 3), sibling('a', 'b', 'full'))).toEqual(['a~b']);
    expect(drawn(sibling('a', 'b', 'full'))).toEqual(['a~b']);
  });

  it('skips half-siblings only when they share some parents but not all', () => {
    expect(drawn(...both.slice(0, 3), sibling('a', 'b', 'half'))).toEqual([]);
    expect(drawn(...both, sibling('a', 'b', 'half'))).toEqual(['a~b']);
    expect(drawn(parent('mom', 'a'), parent('dad', 'b'), sibling('a', 'b', 'half'))).toEqual(['a~b']);
  });

  it('skips step-siblings only when their parents are partners now', () => {
    const apart = [parent('mom', 'a'), parent('dad', 'b'), sibling('a', 'b', 'step')];
    expect(drawn(...apart, partner('dad', 'mom'))).toEqual([]);
    expect(drawn(...apart, partner('dad', 'mom', 'separated'))).toEqual(['a~b']);
    expect(drawn(...apart)).toEqual(['a~b']);
    expect(drawn(...both.slice(0, 3), partner('mom', 'dad'), sibling('a', 'b', 'step'))).toEqual(['a~b']);
  });

  it('draws none in the example, until the lines that explain them are hidden', () => {
    expect(drawn(...example)).toEqual([]);
    expect(drawn(...visibleLines(example, new Set(['rose', 'sam']), []))).toEqual(['rel-anna-ben']);
    expect(drawn(...visibleLines(example, new Set(), ['partner']))).toEqual(['rel-maya-zoe']);
    expect(drawn(...visibleLines(example, new Set(), ['parent']))).toHaveLength(3);
    expect(drawn(...visibleLines(example, new Set(), ['sibling', 'parent']))).toEqual([]);
  });
});

describe('familiesFrom', () => {
  it('sorts the example into brackets', () => {
    expect(short(example)).toEqual([
      'rel-rose-sam: anna,ben',
      'rel-anna-david: leo',
      'rel-tom-anna: maya',
      'rel-ben-priya: noah',
      'children of david: zoe',
    ]);
  });

  it('keeps couples without children, and never joins parents who have no partner line', () => {
    expect(short([partner('a', 'b')])).toEqual(['a=b: ']);
    expect(short([parent('a', 'kid'), parent('b', 'kid'), parent('a', 'kid2')])).toEqual([
      'children of a: kid,kid2',
      'children of b: kid',
    ]);
  });

  it('gives full siblings without parents one bracket, and other siblings one each', () => {
    expect(short([sibling('a', 'b', 'full'), sibling('c', 'd', 'full'), sibling('b', 'c', 'full')])).toEqual(['a~b~c~d']);
    expect(short([sibling('a', 'b', 'full'), sibling('b', 'c', 'half'), sibling('c', 'd', 'half')])).toEqual([
      'a~b',
      'b~c',
      'c~d',
    ]);
    expect(short([sibling('a', 'b', 'full'), sibling('b', 'c', 'full'), parent('mom', 'a')])).toEqual([
      'children of mom: a',
      'a~b',
      'b~c',
    ]);
  });
});
