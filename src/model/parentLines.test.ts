import { describe, expect, it } from 'vitest';
import sample from '../data/sampleFamily.json';
import { describeSharedChild, shareParentLines } from './parentLines';
import type { Id, Relationship } from './types';
import { parseTreeFile } from './validate';

const parent = (parentId: Id, childId: Id): Relationship => ({ id: `${parentId}>${childId}`, type: 'parent', parentId, childId });
const partner = (a: Id, b: Id, status: 'current' | 'separated' = 'current'): Relationship => ({ id: `${a}=${b}`, type: 'partner', a, b, status });

/** The result in short: { 'mom=dad': ['kid'] } for couples, and 'mom>kid' for arrows of their own. */
function share(...relationships: Relationship[]) {
  const { couples, single } = shareParentLines(relationships);

  // Whatever the family looks like, every parent line must be drawn exactly once.
  const drawn = [...couples.flatMap(({ children }) => children.flatMap(({ lines }) => lines)), ...single];
  const expected = relationships.filter((rel) => rel.type === 'parent');
  expect(drawn.map((line) => line.id).sort()).toEqual(expected.map((line) => line.id).sort());

  return {
    couples: Object.fromEntries(couples.map((couple) => [couple.partner.id, couple.children.map((child) => child.childId)])),
    single: single.map((line) => line.id),
  };
}

describe('shareParentLines', () => {
  it('shares one arrow to an only child', () => {
    expect(share(parent('mom', 'kid'), parent('dad', 'kid'), partner('mom', 'dad'))).toEqual({
      couples: { 'mom=dad': ['kid'] },
      single: [],
    });
  });

  it('puts several children on the same couple', () => {
    const kids = ['k1', 'k2', 'k3'];
    const lines = kids.flatMap((kid) => [parent('mom', kid), parent('dad', kid)]);
    expect(share(partner('mom', 'dad'), ...lines)).toEqual({ couples: { 'mom=dad': kids }, single: [] });
  });

  it('keeps the arrow of a single parent, even one with a partner', () => {
    expect(share(parent('mom', 'kid'))).toEqual({ couples: {}, single: ['mom>kid'] });
    expect(share(parent('mom', 'kid'), partner('mom', 'stepdad'))).toEqual({ couples: {}, single: ['mom>kid'] });
  });

  it('keeps both arrows when no partner line joins the parents', () => {
    expect(share(parent('mom', 'kid'), parent('dad', 'kid'))).toEqual({ couples: {}, single: ['mom>kid', 'dad>kid'] });
    const siblings: Relationship = { id: 's', type: 'sibling', a: 'mom', b: 'dad', kind: 'step' };
    expect(share(parent('mom', 'kid'), parent('dad', 'kid'), siblings).single).toHaveLength(2);
  });

  it('shares arrows for partners who have separated', () => {
    expect(share(parent('mom', 'kid'), parent('dad', 'kid'), partner('mom', 'dad', 'separated'))).toEqual({
      couples: { 'mom=dad': ['kid'] },
      single: [],
    });
  });

  it('gives someone with children by two partners a couple for each', () => {
    const result = share(
      ...[parent('mom', 'k1'), parent('ex', 'k1'), parent('mom', 'k2'), parent('dad', 'k2')],
      ...[partner('mom', 'ex', 'separated'), partner('mom', 'dad')],
    );
    expect(result).toEqual({ couples: { 'mom=dad': ['k2'], 'mom=ex': ['k1'] }, single: [] });
  });

  describe('a child with more than two parents', () => {
    const three = [parent('mom', 'kid'), parent('dad', 'kid'), parent('stepdad', 'kid')];

    it('prefers partners who are together now, whatever the order in the file', () => {
      const result = share(partner('mom', 'dad', 'separated'), partner('mom', 'stepdad'), ...three);
      expect(result).toEqual({ couples: { 'mom=stepdad': ['kid'] }, single: ['dad>kid'] });
    });

    it('then goes by the order in the file', () => {
      expect(share(...three, partner('stepdad', 'mom'), partner('mom', 'dad'))).toEqual({
        couples: { 'stepdad=mom': ['kid'] },
        single: ['dad>kid'],
      });
      expect(share(...three, partner('mom', 'dad'), partner('stepdad', 'mom'))).toEqual({
        couples: { 'mom=dad': ['kid'] },
        single: ['stepdad>kid'],
      });
    });

    it('can share two arrows when there are two couples', () => {
      const result = share(...three, parent('stepmom', 'kid'), partner('mom', 'stepdad'), partner('dad', 'stepmom'));
      expect(result).toEqual({ couples: { 'mom=stepdad': ['kid'], 'dad=stepmom': ['kid'] }, single: [] });
    });
  });

  it('lists the two lines in the same order as the partners', () => {
    const { couples } = shareParentLines([parent('mom', 'kid'), parent('dad', 'kid'), partner('dad', 'mom')]);
    expect(couples[0]!.children[0]!.lines.map((line) => line.parentId)).toEqual(['dad', 'mom']);
  });

  it('draws doubled lines from an unusual file once each', () => {
    const doubled = { ...parent('mom', 'kid'), id: 'again' };
    expect(share(parent('mom', 'kid'), doubled, parent('dad', 'kid'), partner('mom', 'dad'), { ...partner('mom', 'dad'), id: 'p2' })).toEqual({
      couples: { 'mom=dad': ['kid'] },
      single: ['again'],
    });
  });

  it('works on the example family', () => {
    expect(share(...parseTreeFile(sample).family.relationships)).toEqual({
      couples: {
        'rel-rose-sam': ['anna', 'ben'],
        'rel-anna-david': ['leo'],
        'rel-ben-priya': ['noah'],
        'rel-tom-anna': ['maya'],
      },
      single: ['rel-david-zoe'],
    });
  });
});

it('describeSharedChild reads naturally', () => {
  const { couples } = shareParentLines([parent('Anna', 'Leo'), parent('David', 'Leo'), partner('Anna', 'David')]);
  expect(describeSharedChild(couples[0]!.children[0]!, (id) => id)).toBe("Anna and David are Leo's parents");
});
