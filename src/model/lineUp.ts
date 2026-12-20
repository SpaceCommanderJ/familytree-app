import { PERSON_HEIGHT, PERSON_WIDTH } from './layout';
import { isSideBySide } from './snapping';
import type { Id, Point } from './types';

/** People are nearly in line when the next one along is off by no more than this... */
const NEAR = 40;
/** ...and all of them together by no more than this. */
const WIDEST_LINE = 60;
/** Gaps are close to even when they differ by no more than this. */
const UNEVEN = 40;
/** The furthest that evening out gaps may move anyone in one go. */
const EVENING_LIMIT = 40;
/** Children who are this close to the middle between their parents are put exactly there. */
const NEARLY_CENTERED = 10;
/** The furthest anyone may end up from where they started, in either direction. */
export const FURTHEST_MOVE = 80;

interface Spot extends Point {
  id: Id;
}

/** A child, and the two parents they are centered between. */
export type Centered = [child: Id, parentA: Id, parentB: Id];

const overlap = (a: Point, b: Point) => Math.abs(a.x - b.x) < PERSON_WIDTH && Math.abs(a.y - b.y) < PERSON_HEIGHT;

/** Whether some bubbles would cover each other that don't yet. */
function causesOverlap(before: Spot[], after: Spot[], fixed: Point[]): boolean {
  return after.some((spot, i) => {
    const old = before[i]!;
    if (old.x === spot.x && old.y === spot.y) return false;
    return (
      after.some((other, j) => j !== i && overlap(spot, other) && !overlap(old, before[j]!)) ||
      fixed.some((other) => overlap(spot, other) && !overlap(old, other))
    );
  });
}

/** Splits sorted numbers at the widest gaps, until each part is nearly one value. */
function nearlyEqual(values: number[]): number[][] {
  let widest = 0;
  for (let i = 1; i < values.length; i++) {
    if (widest === 0 || values[i]! - values[i - 1]! > values[widest]! - values[widest - 1]!) widest = i;
  }
  if (widest === 0) return [values];
  const isLine = values.at(-1)! - values[0]! <= WIDEST_LINE && values[widest]! - values[widest - 1]! <= NEAR;
  return isLine ? [values] : [...nearlyEqual(values.slice(0, widest)), ...nearlyEqual(values.slice(widest))];
}

/** The middle value, so that one person out of line joins the others rather than everyone moving. */
function median(sorted: number[]): number {
  const half = sorted.length / 2;
  return (sorted[Math.ceil(half) - 1]! + sorted[Math.floor(half)]!) / 2;
}

/** Puts people who are nearly in one row (or column) exactly in line. */
function straighten(spots: Spot[], axis: 'x' | 'y', fixed: Point[]): Spot[] {
  const lines = nearlyEqual(spots.map((spot) => spot[axis]).sort((a, b) => a - b));
  return lines.reduce((current, line) => {
    const [low, high] = [line[0]!, line.at(-1)!];
    if (low === high) return current;
    const value = median(line);
    const next = current.map((spot, i) => {
      const before = spots[i]![axis];
      return before >= low && before <= high ? { ...spot, [axis]: value } : spot;
    });
    return causesOverlap(current, next, fixed) ? current : next;
  }, spots);
}

/** Neighbors in a row whose gaps are nearly the same, as lists of x values from left to right. */
function nearlyEvenRuns(spots: Spot[]): number[][] {
  const rows = new Map<number, number[]>();
  for (const { x, y } of spots) rows.set(y, [...(rows.get(y) ?? []), x]);

  const runs: number[][] = [];
  for (const row of rows.values()) {
    row.sort((a, b) => a - b);
    let run: number[] = [];
    let gaps: number[] = [];
    const finish = () => {
      if (gaps.length >= 2) runs.push(run);
    };
    row.forEach((x, i) => {
      const gap = i === 0 ? 0 : x - row[i - 1]!;
      const isNeighbor = gap >= PERSON_WIDTH;
      if (isNeighbor && Math.max(gap, ...gaps) - Math.min(gap, ...gaps) <= UNEVEN) {
        run.push(x);
        gaps.push(gap);
        return;
      }
      finish();
      run = isNeighbor ? [row[i - 1]!, x] : [x];
      gaps = isNeighbor ? [gap] : [];
    });
    finish();
  }
  return runs;
}

const unevenness = (run: number[]) => {
  const gaps = run.slice(1).map((x, i) => x - run[i]!);
  return Math.max(...gaps) - Math.min(...gaps);
};

/**
 * New x values that make every run exactly even and every child exactly centered, moving everyone as little as
 * possible. People in one column share an x, so they stay in line. Null when that can't be done.
 */
function spaceEvenly(weights: Map<number, number>, runs: number[][], centered: number[][]): Map<number, number> | null {
  const now = new Map([...weights.keys()].map((x) => [x, x]));
  // Meeting one wish can spoil another a little, so go around until they all hold.
  for (let round = 0; round < 400; round++) {
    let biggest = 0;
    const set = (x: number, value: number) => {
      biggest = Math.max(biggest, Math.abs(value - now.get(x)!));
      now.set(x, value);
    };
    for (const run of runs) {
      // The closest evenly spaced row, by least squares.
      let [sum, sumI, sumX] = [0, 0, 0];
      run.forEach((x, i) => {
        const weight = weights.get(x)!;
        sum += weight;
        sumI += weight * i;
        sumX += weight * now.get(x)!;
      });
      const [middleI, middleX] = [sumI / sum, sumX / sum];
      let [up, across] = [0, 0];
      run.forEach((x, i) => {
        const weight = weights.get(x)!;
        up += weight * (i - middleI) * (now.get(x)! - middleX);
        across += weight * (i - middleI) ** 2;
      });
      run.forEach((x, i) => set(x, middleX + (up / across) * (i - middleI)));
    }
    for (const [child, a, b] of centered as [number, number, number][]) {
      const off = now.get(child)! - (now.get(a)! + now.get(b)!) / 2;
      const ease = 1 / weights.get(child)! + 0.25 / weights.get(a)! + 0.25 / weights.get(b)!;
      set(child, now.get(child)! - off / ease / weights.get(child)!);
      set(a, now.get(a)! + (0.5 * off) / ease / weights.get(a)!);
      set(b, now.get(b)! + (0.5 * off) / ease / weights.get(b)!);
    }
    if (biggest < 0.0005) {
      // Whole hundredths, so that tiny leftovers never count as out of line.
      return new Map([...now].map(([x, value]) => [x, Math.abs(value - x) < 0.02 ? x : Math.round(value * 100) / 100]));
    }
  }
  return null;
}

/** Evens out the gaps in every row where that moves nobody far, without pulling columns or centered children apart. */
function evenOut(spots: Spot[], centered: Centered[], fixed: Point[]): Spot[] {
  const weights = new Map<number, number>();
  for (const { x } of spots) weights.set(x, (weights.get(x) ?? 0) + 1);
  const xOf = new Map(spots.map(({ id, x }) => [id, x]));
  const middles = centered
    .map((ids) => ids.map((id) => xOf.get(id)!))
    .filter(([child, a, b]) => child !== a && child !== b && a !== b);

  const attempt = (runs: number[][]): Spot[] | null => {
    const values = spaceEvenly(weights, runs, middles);
    if (!values || [...values].some(([from, to]) => Math.abs(to - from) > EVENING_LIMIT)) return null;
    const next = spots.map((spot) => ({ ...spot, x: values.get(spot.x)! }));
    return causesOverlap(spots, next, fixed) ? null : next;
  };

  // Rows that are already even come first, so that fixing another row never spoils them.
  const runs = nearlyEvenRuns(spots).sort((a, b) => unevenness(a) - unevenness(b));
  let accepted: number[][] = [];
  let best = attempt([]) ?? spots;
  for (const run of runs) {
    const next = attempt([...accepted, run]);
    if (!next) continue;
    accepted = [...accepted, run];
    best = next;
  }
  return best;
}

/**
 * Tidies up people who are nearly lined up, and returns the new places of those who move. `fixed` are bubbles that
 * can't move but mustn't be covered. Children who are centered between two parents, or nearly, end up exactly so.
 *
 * The steps are repeated until they change nothing, so tidying up a second time never does anything. If that would
 * take someone too far from where they started, everyone stays put.
 */
export function lineUp(places: Record<Id, Point>, fixed: Point[], pairs: Centered[]): Record<Id, Point> {
  const start: Spot[] = Object.entries(places).map(([id, { x, y }]) => ({ id, x, y }));
  const isSame = (a: Spot[], b: Spot[]) => a.every(({ x, y }, i) => x === b[i]!.x && y === b[i]!.y);

  let spots = start;
  for (let round = 0; round < 30; round++) {
    const now = new Map(spots.map((spot) => [spot.id, spot]));
    const centered = pairs.filter((ids) => {
      const [child, a, b] = ids.map((id) => now.get(id));
      return child && a && b && isSideBySide(a, b) && Math.abs(child.x - (a.x + b.x) / 2) <= NEARLY_CENTERED;
    });
    const rows = straighten(spots, 'y', fixed);
    const next = evenOut(straighten(rows, 'x', fixed), centered, fixed);
    if (isSame(spots, next)) {
      const moved = spots.filter(({ x, y }, i) => x !== start[i]!.x || y !== start[i]!.y);
      return Object.fromEntries(moved.map(({ id, x, y }) => [id, { x, y }]));
    }
    spots = next;
    if (spots.some(({ x, y }, i) => Math.max(Math.abs(x - start[i]!.x), Math.abs(y - start[i]!.y)) > FURTHEST_MOVE)) break;
  }
  return {};
}
