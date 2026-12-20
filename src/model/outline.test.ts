import { describe, expect, it } from 'vitest';
import { PERSON_HEIGHT, PERSON_WIDTH } from './layout';
import { isInOutline, outlineAround, outlinePath, type Outline } from './outline';
import type { Point } from './types';

const at = (x: number, y: number): Point => ({ x, y });
/** The middle of a bubble's photo. */
const photo = (p: Point): Point => ({ x: p.x + 80, y: p.y + 62 });

/** Every corner and edge of every bubble must be inside, and there must be one outer line. */
function expectAround(outline: Outline, people: Point[]) {
  for (const { x, y } of people) {
    for (const dx of [0, 0.5, 1]) {
      for (const dy of [0, 0.5, 1]) {
        expect(isInOutline(outline, at(x + dx * PERSON_WIDTH, y + dy * PERSON_HEIGHT)), `${x} ${y} ${dx} ${dy}`).toBe(true);
      }
    }
  }
}

/** Nothing may be left to fill: every straight line across or down meets the outline at most twice. */
function expectFilled({ loops }: Outline) {
  expect(loops).toHaveLength(1);
  const loop = loops[0]!;
  for (const [axis, across] of [['x', 'y'], ['y', 'x']] as const) {
    const values = loop.map((p) => p[axis]);
    const [low, high] = [Math.min(...values), Math.max(...values)];
    for (let i = 1; i < 60; i++) {
      const at = low + ((high - low) * i) / 60 + 0.0123;
      const meetings = loop.flatMap((a, j) => {
        const b = loop[(j + 1) % loop.length]!;
        return a[axis] > at !== b[axis] > at ? [a[across] + ((at - a[axis]) / (b[axis] - a[axis])) * (b[across] - a[across])] : [];
      });
      // Where an edge runs along the line it can cross back and forth, by a hair.
      const ends = meetings.filter((m, j) => meetings.findIndex((other) => Math.abs(other - m) < 1) === j);
      expect(ends.length === 2 || isLevel(loop, axis, at), `${axis} ${at}`).toBe(true);
    }
  }
}

const isLevel = (loop: Point[], axis: 'x' | 'y', at: number) =>
  loop.some((a, i) => {
    const b = loop[(i + 1) % loop.length]!;
    return Math.abs(a[axis] - at) < 0.5 && Math.abs(b[axis] - at) < 0.5;
  });

/** How far the line turns, in degrees, within about every 40 pixels. */
function turnsAlong(loop: Point[]): number[] {
  const spots: Point[] = [];
  for (const point of loop) {
    const last = spots.at(-1);
    if (!last || Math.hypot(point.x - last.x, point.y - last.y) >= 20) spots.push(point);
  }
  return spots.map((b, i) => {
    const a = spots.at(i - 1)!;
    const c = spots[(i + 1) % spots.length]!;
    const turn = Math.atan2(c.y - b.y, c.x - b.x) - Math.atan2(b.y - a.y, b.x - a.x);
    return Math.abs(((((turn * 180) / Math.PI) % 360) + 540) % 360 - 180);
  });
}

/** The furthest any part of one outline is from the other. */
function furthestMove(a: Outline, b: Outline): number {
  const oneWay = (from: Point[], to: Point[]) =>
    Math.max(...from.map((p) => Math.min(...to.map((q) => Math.hypot(p.x - q.x, p.y - q.y)))));
  return Math.max(oneWay(a.loops[0]!, b.loops[0]!), oneWay(b.loops[0]!, a.loops[0]!));
}

const RING = [at(0, 0), at(240, 0), at(480, 0), at(0, 280), at(480, 280), at(0, 560), at(240, 560), at(480, 560)];
const L_SHAPE = [at(0, 0), at(0, 280), at(0, 560), at(240, 560), at(480, 560)];

describe('outlineAround', () => {
  it('stays close to one person', () => {
    const outline = outlineAround([at(100, 100)]);
    expectAround(outline, [at(100, 100)]);
    const xs = outline.loops[0]!.map((p) => p.x);
    expect(Math.min(...xs)).toBeGreaterThan(50);
    expect(Math.max(...xs)).toBeLessThan(310);
    expect(Math.abs(outline.top.x - 180)).toBeLessThan(1);
    expect(outline.top.y).toBeLessThan(100);
    expect(outline.top.y).toBeGreaterThan(50);
  });

  it('follows an L shape and leaves its empty corner out', () => {
    const outline = outlineAround(L_SHAPE);
    expectAround(outline, L_SHAPE);
    expect(outline.loops).toHaveLength(1);
    for (const empty of [at(240, 0), at(480, 0), at(240, 280), at(480, 280)]) {
      expect(isInOutline(outline, photo(empty)), `${empty.x} ${empty.y}`).toBe(false);
    }
  });

  it('stays in one piece when people are far apart', () => {
    for (const people of [
      [at(0, 0), at(3000, 1800)],
      [at(0, 1800), at(3000, 0)],
      [at(0, 0), at(4000, 0)],
      [at(0, 0), at(0, 4000)],
      [at(0, 0), at(1500, 20), at(700, 2500), at(-900, 900)],
    ]) {
      const outline = outlineAround(people);
      expectAround(outline, people);
      expect(outline.loops).toHaveLength(1);
    }
  });

  it('fills the middle of a ring, however large', () => {
    for (const size of [1, 4]) {
      const ring = RING.map((p) => at(p.x * size, p.y * size));
      const outline = outlineAround(ring);
      expectAround(outline, ring);
      expectFilled(outline);
      expect(isInOutline(outline, photo(at(240 * size, 280 * size)))).toBe(true);
    }
  });

  it('has no inlet between four people in a square, from close together to very far apart', () => {
    for (const size of [200, 280, 400, 600, 900, 1500, 3000, 8000]) {
      // One exact square, and one that is slightly off in every direction.
      for (const off of [0, 9]) {
        const people = [at(0, off), at(size, 0), at(off, size + off), at(size + off, size - off)];
        const outline = outlineAround(people);
        expectAround(outline, people);
        expectFilled(outline);
        for (const [dx, dy] of [[0.5, 0.5], [0.5, 0.02], [0.5, 0.98], [0.02, 0.5], [0.98, 0.5]] as const) {
          expect(isInOutline(outline, at(80 + dx * size, 102 + dy * size)), `${size} ${off} ${dx} ${dy}`).toBe(true);
        }
      }
    }
  });

  it('fills C and U shapes, whichever way they face', () => {
    for (const size of [1, 2.5]) {
      for (const [gap, deeper] of [
        [at(240, 0), at(240, 280)],
        [at(240, 560), at(240, 280)],
        [at(0, 280), at(240, 280)],
        [at(480, 280), at(240, 280)],
      ] as const) {
        const people = RING.filter((p) => p.x !== gap.x || p.y !== gap.y).map((p) => at(p.x * size, p.y * size));
        const outline = outlineAround(people);
        expectAround(outline, people);
        expectFilled(outline);
        for (const { x, y } of [gap, deeper]) {
          expect(isInOutline(outline, photo(at(x * size, y * size))), `${gap.x} ${gap.y} ${size}`).toBe(true);
        }
      }
    }
  });

  it('fills a U only as high as its shorter arm', () => {
    const outline = outlineAround([at(0, -560), at(0, -280), at(0, 0), at(0, 280), at(300, 280), at(600, 280), at(600, 0)]);
    expectFilled(outline);
    expect(isInOutline(outline, photo(at(300, 0)))).toBe(true);
    expect(isInOutline(outline, photo(at(300, -280)))).toBe(false);
  });

  it.each([
    ['T', [at(0, 0), at(240, 0), at(480, 0), at(240, 280), at(240, 560)], [at(0, 280), at(480, 280), at(0, 560), at(480, 560)]],
    ['plus', [at(240, 0), at(0, 280), at(240, 280), at(480, 280), at(240, 560)], [at(0, 0), at(480, 0), at(0, 560), at(480, 560)]],
    [
      'staircase',
      [at(0, 0), at(240, 0), at(240, 280), at(480, 280), at(480, 560), at(720, 560)],
      [at(480, 0), at(720, 0), at(720, 280), at(0, 280), at(0, 560), at(240, 560)],
    ],
    [
      'crooked L',
      [at(12, 0), at(-9, 270), at(6, 566), at(236, 545), at(490, 571)],
      [at(240, 0), at(480, 0), at(240, 280), at(480, 280)],
    ],
  ])('leaves the empty corners of a %s out', (_name, people, corners) => {
    const outline = outlineAround(people);
    expectAround(outline, people);
    expectFilled(outline);
    for (const corner of corners) expect(isInOutline(outline, photo(corner)), `${corner.x} ${corner.y}`).toBe(false);
  });

  it('rounds the corners of filled areas, without steps', () => {
    // A U with a tall left arm, and slightly sloping edges that would show up any steps.
    const people = [at(0, -900), at(0, -300), at(0, 0), at(0, 900), at(900, 930), at(907, 0)];
    const loop = outlineAround(people).loops[0]!;
    const turns = turnsAlong(loop);
    expect(Math.max(...turns)).toBeLessThan(50);
  });

  it('changes only a little when someone moves a little', () => {
    const groups = [
      [at(0, 0), at(700, 0), at(0, 700), at(700, 700)],
      [at(500, 0), at(0, 500), at(1000, 500), at(500, 1000)],
      [at(0, 0), at(600, 0), at(300, 900)],
      [...L_SHAPE],
      RING.slice(1),
    ];
    for (const people of groups) {
      people.forEach((person, who) => {
        const steps = [-6, -4, -2, 0, 2, 4, 6].map((d) =>
          outlineAround(people.map((p, i) => (i === who ? at(person.x + d, person.y + d / 2) : p))),
        );
        for (let i = 1; i < steps.length; i++) {
          expect(furthestMove(steps[i - 1]!, steps[i]!), `${who} of ${people.length}`).toBeLessThan(30);
          expect(Math.abs(steps[i]!.top.x - steps[i - 1]!.top.x)).toBeLessThan(40);
        }
      });
    }
  });

  it('keeps its shape when everyone moves together, and whatever order they are in', () => {
    const still = outlineAround(L_SHAPE);
    const moved = outlineAround([...L_SHAPE].reverse().map((p) => at(p.x + 33.3, p.y - 12.7)));
    expect(moved.loops[0]).toHaveLength(still.loops[0]!.length);
    expect(moved.loops[0]![5]!.x - still.loops[0]![5]!.x).toBeCloseTo(33.3);
    expect(moved.top.y - still.top.y).toBeCloseTo(-12.7);
  });

  it('puts the name tag on top of the highest person, or in the middle of a level top', () => {
    const { top, loops } = outlineAround([at(0, 0), at(0, 400), at(800, 400), at(800, 0)]);
    expect(Math.abs(top.x - 480)).toBeLessThan(2);
    expect(top.y).toBeCloseTo(Math.min(...loops[0]!.map((p) => p.y)), 1);
    const { top: higher } = outlineAround([at(0, 0), at(0, 400), at(800, 400), at(800, -160)]);
    expect(Math.abs(higher.x - 880)).toBeLessThan(20);
  });

  it('keeps the name tag on the outline while it glides toward someone who moves up', () => {
    for (let up = 0; up <= 160; up += 10) {
      const outline = outlineAround([at(0, 0), at(0, 400), at(800, 400), at(800, -up)]);
      const { x, y } = outline.top;
      expect(isInOutline(outline, { x, y: y + 1 })).toBe(true);
      expect(isInOutline(outline, { x, y: y - 1 })).toBe(false);
    }
  });

  it('copes with people in the same spot', () => {
    expectAround(outlineAround([at(0, 0), at(0, 0), at(0, 0)]), [at(0, 0)]);
  });

  it('is quick enough to follow a drag', () => {
    const people = Array.from({ length: 30 }, (_, i) => at((i % 6) * 260, Math.floor(i / 6) * 300));
    const start = performance.now();
    for (let i = 0; i < 10; i++) outlineAround([...people, at(1800 + i * 7, 300)]);
    expect((performance.now() - start) / 10).toBeLessThan(60);
  });

  it('is quick enough when people are far apart too', () => {
    const start = performance.now();
    for (let i = 0; i < 10; i++) outlineAround([at(0, 0), at(3000 + i, 0), at(0, 3000), at(3000, 3000)]);
    expect((performance.now() - start) / 10).toBeLessThan(60);
  });
});

it('outlinePath draws one closed line per loop', () => {
  const path = outlinePath(outlineAround(L_SHAPE));
  expect(path).toMatch(/^M [-\d. ]+Q .* Z$/);
  expect(path).not.toMatch(/NaN|Infinity/);
});
