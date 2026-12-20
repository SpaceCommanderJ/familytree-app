import { describe, expect, it } from 'vitest';
import sample from '../data/sampleFamily.json';
import { PERSON_HEIGHT, PERSON_WIDTH } from './layout';
import { FURTHEST_MOVE, lineUp, type Centered } from './lineUp';
import type { Id, Point } from './types';

type Places = Record<Id, Point>;

const at = (x: number, y: number): Point => ({ x, y });
const after = (places: Places, fixed: Point[] = [], pairs: Centered[] = []): Places => ({
  ...places,
  ...lineUp(places, fixed, pairs),
});
const overlaps = (places: Places) => {
  const spots = Object.entries(places);
  return spots.flatMap(([a, p], i) =>
    spots.slice(i + 1).flatMap(([b, q]) =>
      Math.abs(p.x - q.x) < PERSON_WIDTH && Math.abs(p.y - q.y) < PERSON_HEIGHT ? [`${a} ${b}`] : [],
    ),
  );
};

describe('lineUp', () => {
  it('puts people who are nearly in a row exactly in line, led by those who already are', () => {
    const places = { a: at(0, 100), b: at(300, 100), c: at(900, 118) };
    expect(lineUp(places, [], [])).toEqual({ c: at(900, 100) });
  });

  it('does the same for columns', () => {
    expect(lineUp({ a: at(50, 0), b: at(50, 300), c: at(62, 600) }, [], [])).toEqual({ c: at(50, 600) });
  });

  it('leaves people who are not close to lining up', () => {
    expect(lineUp({ a: at(0, 0), b: at(300, 70), c: at(700, 400) }, [], [])).toEqual({});
    expect(lineUp({}, [], [])).toEqual({});
  });

  it('evens out gaps that are nearly even, and only those', () => {
    const { a, b, c } = after({ a: at(0, 0), b: at(250, 0), c: at(480, 0) });
    expect(b!.x - a!.x).toBeCloseTo(c!.x - b!.x, 1);
    expect(lineUp({ a: at(0, 0), b: at(240, 0), c: at(700, 0) }, [], [])).toEqual({});
  });

  it('evens out a row without breaking the columns it is part of', () => {
    const tidy = after({ a: at(0, 0), b: at(260, 0), c: at(480, 0), d: at(0, 300), e: at(260, 300), f: at(480, 300) });
    for (const [top, bottom] of ['ad', 'be', 'cf']) expect(tidy[top!]!.x).toBe(tidy[bottom!]!.x);
    expect(tidy.b!.x - tidy.a!.x).toBeCloseTo(tidy.c!.x - tidy.b!.x, 1);
  });

  it('keeps a centered child centered, so that the arrow stays straight', () => {
    const places = { mom: at(0, 0), dad: at(300, 0), kid: at(150, 300), gran: at(20, -300) };
    const tidy = after(places, [], [['kid', 'mom', 'dad']]);
    expect(tidy.gran!.x).toBe(tidy.mom!.x);
    expect(tidy.kid!.x).toBeCloseTo((tidy.mom!.x + tidy.dad!.x) / 2, 1);
  });

  it('centers a child who is nearly in the middle', () => {
    const places = { mom: at(0, 0), dad: at(300, 0), kid: at(157, 300), kid2: at(170, 300) };
    const tidy = after(places, [], [['kid', 'mom', 'dad']]);
    expect(tidy.kid!.x).toBeCloseTo((tidy.mom!.x + tidy.dad!.x) / 2, 1);
    expect(lineUp(places, [], [['kid2', 'mom', 'dad']])).not.toHaveProperty('mom');
  });

  it('never moves one bubble over another, or over someone hidden', () => {
    // Straightening the row would push b down onto c.
    const places = { a: at(0, 30), a2: at(-300, 30), b: at(300, 0), c: at(300, 210) };
    expect(overlaps(after(places))).toEqual([]);
    expect(lineUp({ a: at(0, 30), a2: at(-300, 30), b: at(300, 0) }, [at(300, 210)], [])).not.toHaveProperty('b');
  });

  it('restores the example after a few nudges', () => {
    const original: Places = sample.canvas.people;
    const nudged = {
      ...original,
      anna: at(260, 272),
      ben: at(868, 247),
      leo: at(380, 555),
      noah: at(980, 528),
    };
    const tidy = after(nudged);
    for (const id of ['tom', 'anna', 'david', 'ben', 'priya']) expect(tidy[id]!.y, id).toBe(260);
    for (const id of ['maya', 'leo', 'zoe', 'noah']) expect(tidy[id]!.y, id).toBe(540);
    expect(tidy.ben!.x).toBe(tidy.sam!.x);
    expect(tidy.jo).toEqual(original.jo);
  });

  it('holds its promises for hundreds of untidy trees', () => {
    let seed = 7;
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    let tidied = 0;
    let skipped = 0;
    for (let round = 0; round < 400; round++) {
      const places: Places = {};
      const wobble = 10 + random() * 60;
      for (let row = 0; row < 4; row++) {
        let x = random() * 300;
        for (let i = 0; i < 2 + random() * 5; i++) {
          places[`${row}${i}`] = at(x + (random() - 0.5) * wobble, row * 280 + (random() - 0.5) * wobble);
          x += 200 + random() * 120;
        }
      }
      const pairs: Centered[] = [['10', '00', '01'], ['20', '10', '11']];
      const tidy = after(places, [], pairs);
      const changed = Object.keys(lineUp(places, [], pairs)).length > 0;
      if (changed) tidied++;
      else skipped++;

      expect(lineUp(tidy, [], pairs), `round ${round}: a second time changes nothing`).toEqual({});
      const before = overlaps(places);
      expect(overlaps(tidy).filter((pair) => !before.includes(pair)), `round ${round}: no new overlaps`).toEqual([]);
      for (const [id, { x, y }] of Object.entries(places)) {
        expect(Math.abs(tidy[id]!.x - x)).toBeLessThanOrEqual(FURTHEST_MOVE);
        expect(Math.abs(tidy[id]!.y - y)).toBeLessThanOrEqual(FURTHEST_MOVE);
        // Everyone in a row keeps their order.
        for (const [other, spot] of Object.entries(places)) {
          if (id[0] === other[0] && spot.x - x >= PERSON_WIDTH) expect(tidy[other]!.x).toBeGreaterThan(tidy[id]!.x);
        }
      }
    }
    // Giving up on a whole tree should be rare.
    expect(skipped, `${tidied} tidied`).toBeLessThan(40);
  });
});
