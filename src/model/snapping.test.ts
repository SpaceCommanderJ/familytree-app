import { describe, expect, it } from 'vitest';
import sample from '../data/sampleFamily.json';
import { parentPairs, snapIntoLine } from './snapping';
import type { Point } from './types';
import { parseTreeFile } from './validate';

const at = (x: number, y: number): Point => ({ x, y });

describe('snapIntoLine', () => {
  const other = at(100, 200);

  it('snaps into a row or a column, with a guide to the person they line up with', () => {
    expect(snapIntoLine(at(500, 205), [other], [], 8)).toEqual({
      position: at(500, 200),
      guides: [{ from: other, to: at(500, 200) }],
    });
    expect(snapIntoLine(at(93, 600), [other], [], 8)).toEqual({
      position: at(100, 600),
      guides: [{ from: other, to: at(100, 600) }],
    });
  });

  it('can do both at once, with different people', () => {
    const { position, guides } = snapIntoLine(at(497, 203), [other, at(500, 900)], [], 8);
    expect(position).toEqual(at(500, 200));
    expect(guides).toHaveLength(2);
    for (const guide of guides) expect(guide.to).toEqual(at(500, 200));
  });

  it('leaves them alone beyond the distance', () => {
    expect(snapIntoLine(at(500, 208.5), [other], [], 8)).toEqual({ position: at(500, 208.5), guides: [] });
    expect(snapIntoLine(at(5, 5), [], [], 8)).toEqual({ position: at(5, 5), guides: [] });
  });

  it('picks the closest line, and the closest person on it', () => {
    expect(snapIntoLine(at(500, 205), [other, at(0, 206)], [], 8).position.y).toBe(206);
    const { guides } = snapIntoLine(at(500, 205), [other, at(700, 200)], [], 8);
    expect(guides[0]!.from).toEqual(at(700, 200));
  });

  it('snaps to the middle of two parents, where the arrow drops straight down', () => {
    const { position, guides } = snapIntoLine(at(205, 500), [], [[at(0, 0), at(400, 20)]], 8);
    expect(position).toEqual(at(200, 500));
    expect(guides[0]!.from).toEqual(at(200, 10));
  });

  it('uses the height instead when the parents are above each other', () => {
    expect(snapIntoLine(at(500, 145), [], [[at(0, 0), at(20, 300)]], 8).position).toEqual(at(500, 150));
    expect(snapIntoLine(at(12, 500), [], [[at(0, 0), at(20, 300)]], 8).position).toEqual(at(12, 500));
  });
});

describe('parentPairs', () => {
  const { relationships } = parseTreeFile(sample).family;

  it('finds a couple, or two parents who have no partner line', () => {
    expect(parentPairs(relationships, 'noah')).toEqual([['ben', 'priya']]);
    const unmarried = relationships.filter((rel) => rel.type !== 'partner');
    expect(parentPairs(unmarried, 'noah')).toEqual([['ben', 'priya']]);
  });

  it('finds nothing for someone with one parent or none', () => {
    expect(parentPairs(relationships, 'zoe')).toEqual([]);
    expect(parentPairs(relationships, 'jo')).toEqual([]);
  });
});
