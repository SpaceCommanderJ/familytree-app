import { describe, expect, it } from 'vitest';
import sample from '../data/sampleFamily.json';
import { AVATAR_RADIUS } from '../model/layout';
import type { Box, Id, Point } from '../model/types';
import { parseTreeFile } from '../model/validate';
import { treeEdgesFor } from './treeEdges';
import { planTreeRoutes, roundedPath, type FamilyRoute, type RouteRequest, type TreePlan } from './treeRoutes';

type Spots = Record<Id, [x: number, y: number]>;
const HEIGHT = 150;
const boxesOf = (spots: Spots) =>
  new Map(Object.entries(spots).map(([id, [x, y]]): [Id, Box] => [id, { x, y, width: 160, height: HEIGHT }]));
const family = (parents: string, children: string): RouteRequest => ({
  id: `${parents}:${children}`,
  parents: [...parents],
  children: [...children],
});

const linesOf = (route: FamilyRoute) => [...route.bracket, ...[...route.branches.values()].flatMap((b) => b.lines)];
const partsOf = (route: FamilyRoute) =>
  linesOf(route).flatMap((line) => line.slice(1).map((to, i): [Point, Point] => [line[i]!, to]));
const isFlat = ([a, b]: [Point, Point]) => a.y === b.y;
const span = (a: number, b: number) => [Math.min(a, b), Math.max(a, b)] as const;

/** Lines that run behind someone they don't belong to. */
function hidden({ parents, children }: RouteRequest, route: FamilyRoute, spots: Spots): Id[] {
  return Object.entries(spots)
    .filter(([id]) => !parents.includes(id) && !children.includes(id))
    .filter(([, [x, y]]) =>
      partsOf(route).some(([a, b]) => {
        const [left, right] = span(a.x, b.x);
        const [top, bottom] = span(a.y, b.y);
        return right > x + 80 - AVATAR_RADIUS && left < x + 80 + AVATAR_RADIUS && bottom > y && top < y + HEIGHT;
      }),
    )
    .map(([id]) => id);
}

/** Horizontal lines of two families on top of each other. */
const areStacked = (one: FamilyRoute, two: FamilyRoute) =>
  partsOf(one)
    .filter(isFlat)
    .some(([a, b]) =>
      partsOf(two)
        .filter(isFlat)
        .some(([c, d]) => {
          const [from, to] = span(a.x, b.x);
          const [start, end] = span(c.x, d.x);
          return Math.abs(a.y - c.y) < 10 && Math.min(to, end) - Math.max(from, start) > 0;
        }),
    );

function plan(requests: RouteRequest[], spots: Spots, previous?: TreePlan): TreePlan {
  const result = planTreeRoutes(requests, boxesOf(spots), previous);
  for (const request of requests) {
    const route = result.routes.get(request.id)!;
    for (const [a, b] of partsOf(route)) expect(a.x === b.x || a.y === b.y).toBe(true);
    for (const id of request.children) {
      if (request.parents.length === 0) continue;
      const { lines, hasArrow } = route.branches.get(id)!;
      // Every line ends at its child, and only has an arrowhead when the child isn't below the bar.
      const end = lines.at(-1)!.at(-1)!;
      expect(Math.abs(end.x - spots[id]![0] - 80)).toBeLessThan(AVATAR_RADIUS + 3.01);
      expect(hasArrow).toBe(spots[id]![1] < route.barY + 4);
    }
  }
  return result;
}

const only = (requests: RouteRequest[], spots: Spots) => [...plan(requests, spots).routes.values()];

describe('one family', () => {
  it('draws three children as in the sketch', () => {
    const [route] = only([family('PQ', 'abc')], { P: [0, 0], Q: [520, 0], a: [60, 300], b: [260, 300], c: [460, 300] });
    const y = route!.barY;
    expect(y).toBeGreaterThan(HEIGHT);
    expect(y).toBeLessThan(300);
    expect(route!.bracket).toEqual([[{ x: 80, y: 62 }, { x: 80, y }, { x: 600, y }, { x: 600, y: 62 }]]);
    expect(route!.branches.get('b')).toEqual({ lines: [[{ x: 340, y }, { x: 340, y: 362 }]], hasArrow: false });
  });

  it('makes the bar longer for children outside, and gives each child their own part of it', () => {
    const [route] = only([family('PQ', 'ab')], { P: [300, 0], Q: [520, 0], a: [760, 300], b: [980, 300] });
    const y = route!.barY;
    expect(route!.branches.get('a')!.lines[0]).toEqual([{ x: 600, y }, { x: 840, y }]);
    expect(route!.branches.get('b')!.lines[0]!.slice(0, 2)).toEqual([{ x: 840, y }, { x: 1060, y }]);
  });

  it('draws a bracket for a couple without children', () => {
    const [route] = only([family('PQ', '')], { P: [0, 0], Q: [300, 40] });
    expect(route!.bracket).toHaveLength(1);
    expect(route!.barY).toBeGreaterThan(40 + HEIGHT);
  });

  it('makes a nearly straight line to an only child quite straight', () => {
    const [route] = only([family('P', 'a')], { P: [0, 0], a: [9, 300] });
    expect(route!.bracket).toEqual([]);
    expect(route!.branches.get('a')!.lines).toEqual([[{ x: 80, y: 62 }, { x: 80, y: 362 }]]);
  });

  it('joins siblings from above', () => {
    const [route] = only([family('', 'abc')], { a: [0, 100], b: [240, 60], c: [480, 100] });
    expect(route!.barY).toBeLessThan(60);
    expect(route!.bracket).toHaveLength(2);
  });
});

const HARD: [string, RouteRequest[], Spots][] = [
  ['stacked partners', [family('PQ', 'ab')], { P: [300, 0], Q: [300, 260], a: [200, 520], b: [420, 520] }],
  ['children above', [family('PQ', 'ab')], { P: [200, 400], Q: [440, 400], a: [200, 60], b: [440, 60] }],
  ['children beside', [family('PQ', 'ab')], { P: [200, 200], Q: [440, 200], a: [0, 200], b: [700, 120] }],
  ['different heights', [family('PQ', 'ab')], { P: [100, 0], Q: [440, 220], a: [100, 480], b: [340, 480] }],
  ['someone between the partners', [family('PQ', 'a')], { P: [0, 0], Q: [500, 0], X: [260, 40], a: [260, 560], Y: [260, 300] }],
  [
    'children of two families mixed',
    [family('PQ', 'ab'), family('RT', 'cd')],
    { P: [0, 0], Q: [240, 0], R: [500, 0], T: [740, 0], a: [60, 320], b: [560, 320], c: [300, 320], d: [800, 320] },
  ],
  [
    'three partners',
    [family('PQ', 'a'), family('PR', 'b'), family('PT', 'c')],
    { P: [400, 0], Q: [150, 0], R: [650, 0], T: [900, 0], a: [250, 300], b: [500, 300], c: [760, 300] },
  ],
  ['parents without a partner line', [family('P', 'ab'), family('Q', 'a')], { P: [100, 0], Q: [500, 0], a: [300, 300], b: [60, 300] }],
];

describe('several families', () => {
  it.each(HARD)('never runs behind anyone or on top of another family: %s', (_name, requests, spots) => {
    const { routes } = plan(requests, spots);
    requests.forEach((request, i) => {
      const route = routes.get(request.id)!;
      expect(hidden(request, route, spots)).toEqual([]);
      for (const other of requests.slice(i + 1)) expect(areStacked(route, routes.get(other.id)!)).toBe(false);
    });
  });

  it('gives each couple of a shared person their own height, and their own place to start', () => {
    const [, requests, spots] = HARD.find(([name]) => name === 'three partners')!;
    const routes = only(requests, spots);
    const heights = routes.map(({ barY }) => barY).sort((a, b) => a - b);
    expect(heights[1]! - heights[0]!).toBeGreaterThanOrEqual(14);
    expect(heights[2]! - heights[1]!).toBeGreaterThanOrEqual(14);
    const starts = routes.flatMap(({ bracket }) => bracket.flatMap((line) => line.filter(({ y }) => y === 62)).map(({ x }) => x));
    expect(new Set(starts.filter((x) => x > 400 && x < 560)).size).toBe(3);
  });

  it('leaves an opening where lines of two families cross', () => {
    const [, requests, spots] = HARD.find(([name]) => name.startsWith('children of two'))!;
    expect(only(requests, spots).flatMap(({ gaps }) => gaps).length).toBeGreaterThan(0);
  });

  it('copes with any arrangement, also people in the same spot', () => {
    let seed = 7;
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const requests = [family('PQ', 'abc'), family('PR', 'd'), family('Q', 'e'), family('', 'fg'), family('ab', '')];
    let previous: TreePlan | undefined;
    for (let i = 0; i < 150; i++) {
      const size = i % 10 === 0 ? 0 : 1400;
      const spots: Spots = Object.fromEntries([...'PQRabcdefg'].map((id) => [id, [random() * size, random() * size]]));
      previous = plan(requests, spots, previous);
    }
  });

  it('leaves out families with someone missing', () => {
    expect(planTreeRoutes([family('PQ', 'a')], boxesOf({ P: [0, 0], Q: [300, 0] })).routes.size).toBe(0);
  });
});

describe('the example', () => {
  const tree = parseTreeFile(sample);
  const { requests } = treeEdgesFor(tree.family.relationships, (id) => id);
  const spots: Spots = Object.fromEntries(Object.entries(tree.canvas.people).map(([id, { x, y }]) => [id, [x, y]]));

  it('needs no arrowheads or crossings, and runs behind nobody', () => {
    const { routes } = plan(requests, spots);
    for (const request of requests) {
      const route = routes.get(request.id)!;
      expect(hidden(request, route, spots)).toEqual([]);
      expect(route.gaps).toEqual([]);
      expect([...route.branches.values()].some(({ hasArrow }) => hasArrow)).toBe(false);
    }
  });

  it('never switches back and forth, or jumps without a new route, while someone is dragged', () => {
    const routeOf = ({ layouts }: TreePlan) => JSON.stringify([...layouts].map(([id, { choice }]) => [id, choice.bar, choice.links]));
    const numbers = ({ routes }: TreePlan) => [...routes.values()].flatMap(({ barY, bracket }) => [barY, ...bracket.flat().flatMap(({ x, y }) => [x, y])]);
    for (const who of ['anna', 'ben', 'leo', 'sam']) {
      let last = plan(requests, spots);
      const seen: string[] = [routeOf(last)];
      for (let step = 1; step <= 160; step++) {
        const [x, y] = spots[who]!;
        const moved: [number, number] = [x + Math.sin(step / 25) * 80, y - (1 - Math.cos(step / 25)) * 60];
        const next = plan(requests, { ...spots, [who]: moved }, last);
        const route = routeOf(next);
        if (route === seen.at(-1)) {
          const [before, after] = [numbers(last), numbers(next)];
          if (before.length === after.length) {
            expect(Math.max(...after.map((value, i) => Math.abs(value - before[i]!)))).toBeLessThan(30);
          }
        } else {
          expect(seen.slice(-8)).not.toContain(route);
        }
        seen.push(route);
        last = next;
      }
    }
  });

  it('stays as it is when nothing moves', () => {
    const first = plan(requests, spots);
    expect(plan(requests, spots, first).routes).toEqual(first.routes);
  });

  it('is quick enough to follow a drag in a big tree', () => {
    const many: RouteRequest[] = [];
    const places: Spots = {};
    for (let i = 0; i < 6; i++) {
      for (const { id, parents, children } of requests) {
        many.push({ id: `${i} ${id}`, parents: parents.map((p) => `${i} ${p}`), children: children.map((c) => `${i} ${c}`) });
      }
      for (const [id, [x, y]] of Object.entries(spots)) places[`${i} ${id}`] = [x + (i % 3) * 1500, y + Math.floor(i / 3) * 900];
    }
    let last = planTreeRoutes(many, boxesOf(places));
    const start = performance.now();
    for (let i = 1; i <= 20; i++) last = planTreeRoutes(many, boxesOf({ ...places, '4 anna': [1760 + i * 4, 1160] }), last);
    expect((performance.now() - start) / 20).toBeLessThan(30);
  });
});

describe('roundedPath', () => {
  it('rounds corners, less so when there is little space', () => {
    expect(roundedPath([{ x: 0, y: 0 }, { x: 0, y: 50 }, { x: 8, y: 50 }])).toBe('M 0.0 0.0 L 0.0 46.0 Q 0.0 50.0 4.0 50.0 L 8.0 50.0');
  });

  it('interrupts horizontal lines, whichever way they run', () => {
    const line = [{ x: 0, y: 5 }, { x: 100, y: 5 }];
    const gaps = [{ x: 70, y: 5 }, { x: 30, y: 5 }, { x: 50, y: 99 }, { x: 98, y: 5 }];
    expect(roundedPath(line, gaps)).toBe('M 0.0 5.0 L 21.0 5.0 M 39.0 5.0 L 61.0 5.0 M 79.0 5.0 L 100.0 5.0');
    expect(roundedPath([...line].reverse(), gaps)).toBe('M 100.0 5.0 L 79.0 5.0 M 61.0 5.0 L 39.0 5.0 M 21.0 5.0 L 0.0 5.0');
  });
});
