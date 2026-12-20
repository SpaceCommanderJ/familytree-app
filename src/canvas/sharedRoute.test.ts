import { describe, expect, it } from 'vitest';
import { AVATAR_RADIUS } from '../model/layout';
import type { Point } from '../model/types';
import { planSharedRoute } from './sharedRoute';

const at = (x: number, y: number): Point => ({ x, y });

/** The shortest distance from a photo to the lines, checked every few pixels. */
function gap(photo: Point, ...path: Point[]): number {
  let nearest = Infinity;
  for (let i = 1; i < path.length; i++) {
    for (let t = 0; t <= 1; t += 0.005) {
      const x = path[i - 1]!.x + (path[i]!.x - path[i - 1]!.x) * t;
      const y = path[i - 1]!.y + (path[i]!.y - path[i - 1]!.y) * t;
      nearest = Math.min(nearest, Math.hypot(photo.x - x, photo.y - y));
    }
  }
  return nearest;
}

describe('planSharedRoute', () => {
  it('goes straight from the middle of the partner line to an only child', () => {
    expect(planSharedRoute(at(0, 0), at(240, 0), [at(300, 280)])).toEqual({ start: at(120, 0), fork: at(120, 0) });
  });

  it('gives several children one stem, at a right angle to the partner line', () => {
    const { start, fork } = planSharedRoute(at(0, 0), at(240, 0), [at(-80, 280), at(120, 280), at(320, 280)]);
    expect(start).toEqual(at(120, 0));
    expect(fork.x).toBeCloseTo(120);
    expect(fork.y).toBeGreaterThan(30);
    expect(fork.y).toBeLessThan(200);
  });

  it('turns the stem towards children above their parents', () => {
    const { fork } = planSharedRoute(at(0, 0), at(240, 0), [at(0, -280), at(240, -280)]);
    expect(fork.x).toBeCloseTo(120);
    expect(fork.y).toBeLessThan(-30);
  });

  it('gives the same route whichever partner is listed first', () => {
    const kids = [at(0, 280), at(240, 300)];
    const one = planSharedRoute(at(0, 0), at(240, 20), kids);
    const two = planSharedRoute(at(240, 20), at(0, 0), kids);
    expect(one.fork.x).toBeCloseTo(two.fork.x);
    expect(one.fork.y).toBeCloseTo(two.fork.y);
  });

  const places: [string, Point, Point, Point[]][] = [
    ['stacked partners, one child below', at(0, 0), at(0, 240), [at(0, 520)]],
    ['stacked partners, children below', at(0, 0), at(0, 240), [at(-100, 520), at(100, 520)]],
    ['stacked partners, children beside', at(0, 0), at(0, 240), [at(300, 0), at(300, 240)]],
    ['a child in line with the partners', at(0, 0), at(240, 0), [at(500, 0)]],
    ['children in line on both sides', at(0, 0), at(240, 0), [at(500, 0), at(-260, 0)]],
    ['children above and below', at(0, 0), at(240, 0), [at(120, -280), at(120, 280)]],
    ['partners far apart', at(0, 0), at(1600, 300), [at(200, 500), at(1500, 700)]],
    ['a wide row of children', at(0, 0), at(240, 0), [-420, -240, -60, 120, 300, 480, 660].map((x) => at(x, 280))],
  ];

  it.each(places)('never runs behind a photo: %s', (_name, a, b, children) => {
    const { start, fork } = planSharedRoute(a, b, children);
    for (const child of children) {
      for (const photo of [a, b, ...children.filter((other) => other !== child)]) {
        expect(gap(photo, start, fork, child)).toBeGreaterThan(AVATAR_RADIUS);
      }
      expect(Math.hypot(child.x - fork.x, child.y - fork.y)).toBeGreaterThan(AVATAR_RADIUS);
    }
  });

  it('still gives real numbers when everyone is in the same spot', () => {
    const { start, fork } = planSharedRoute(at(5, 5), at(5, 5), [at(5, 5), at(5, 5)]);
    expect([start.x, start.y, fork.x, fork.y].every(Number.isFinite)).toBe(true);
  });
});
