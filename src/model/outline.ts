import { PERSON_HEIGHT, PERSON_WIDTH } from './layout';
import type { Point } from './types';

/** A snug outline around some bubbles. */
export interface Outline {
  /** Closed lines. There is only ever one, since the outline is in one piece and has no holes. */
  loops: Point[][];
  /** The middle of the highest edge, where the name tag goes. */
  top: Point;
}

/** Space between a bubble and the outline. */
const PADDING = 30;
const CORNER = 44;
/** Half the width of the bridge between people who stand far apart, and between close neighbors. */
const BRIDGE = 44;
const WIDE_BRIDGE = 92;
/** A bridge that is this much longer than the way around it no longer has any effect. */
const DETOUR = 1.12;
/** How softly shapes melt together where they meet. */
const SOFTNESS = 20;
/** Beyond this distance a shape has no noticeable effect. */
const REACH = SOFTNESS * 5;
/** How far the corners of filled areas are rounded off. */
const ROUNDING = 24;
/** The outline is traced on a grid with this spacing, or a coarser one when that would take too many points. */
const CELL = 16;
const MOST_POINTS = 100_000;

/** A line through two or more points, with the space around it. */
interface Bridge {
  points: Point[];
  halfWidth: number;
  /** From 0, which has no effect, to 1. */
  strength: number;
}

const distanceBetween = (a: Point, b: Point) => Math.hypot(b.x - a.x, b.y - a.y);
const partWay = (a: Point, b: Point, t: number): Point => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });

/** Neighbors get a wide bridge, so that the outline hardly narrows between them. */
const halfWidthFor = (length: number) =>
  WIDE_BRIDGE - (WIDE_BRIDGE - BRIDGE) * Math.min(1, Math.max(0, (length - 320) / 320));

/** The shortest set of links that joins everyone, as a list of who each person is linked to. */
function shortestLinks(middles: Point[]): number[][] {
  const links: number[][] = middles.map(() => []);
  let waiting = middles.slice(1).map((to, i) => ({ from: 0, to: i + 1, length: distanceBetween(middles[0]!, to) }));
  while (waiting.length > 0) {
    const next = waiting.reduce((a, b) => (b.length < a.length ? b : a));
    links[next.from]!.push(next.to);
    links[next.to]!.push(next.from);
    waiting = waiting
      .filter((other) => other !== next)
      .map((other) => {
        const length = distanceBetween(middles[next.to]!, middles[other.to]!);
        return length < other.length ? { from: next.to, to: other.to, length } : other;
      });
  }
  return links;
}

/**
 * Bridges that join everyone along the shortest links, and others that are almost as short.
 *
 * With the shortest alone, one person moving slightly could make a bridge vanish and another appear elsewhere.
 * Instead, a bridge that is a little too long bends toward the way around it, and has joined it by the time it is
 * gone, so the outline always changes gradually.
 */
function bridgesBetween(middles: Point[]): Bridge[] {
  const links = shortestLinks(middles);
  const bridges: Bridge[] = [];
  middles.forEach((start, first) => {
    const visit = (path: number[], longest: number) => {
      const at = path.at(-1)!;
      const length = distanceBetween(start, middles[at]!);
      if (path.length === 2 && first < at) {
        bridges.push({ points: [start, middles[at]!], halfWidth: halfWidthFor(length), strength: 1 });
      } else if (path.length > 2 && first < at && length > 0 && length < longest * DETOUR) {
        const strength = Math.min(1, (DETOUR - length / longest) / (DETOUR - 1));
        bridges.push({ points: bend(path.map((i) => middles[i]!), strength), halfWidth: halfWidthFor(length), strength });
      }
      for (const next of links[at]!) {
        if (next !== path.at(-2)) visit([...path, next], Math.max(longest, distanceBetween(middles[at]!, middles[next]!)));
      }
    };
    visit([first], 0);
  });
  return bridges;
}

/** A path pulled toward the straight line between its ends: not at all at 0, and completely at 1. */
function bend(path: Point[], pull: number): Point[] {
  const [start, end] = [path[0]!, path.at(-1)!];
  if (pull === 1) return [start, end];
  const along = path.map(() => 0);
  for (let i = 1; i < path.length; i++) along[i] = along[i - 1]! + distanceBetween(path[i - 1]!, path[i]!);
  return path.map((point, i) => partWay(point, partWay(start, end, along[i]! / along.at(-1)!), pull));
}

/** Distance to the edge of a rounded box around a bubble. Negative inside. */
function distanceToBubble(x: number, y: number, middle: Point): number {
  const dx = Math.abs(x - middle.x) - (PERSON_WIDTH / 2 - CORNER);
  const dy = Math.abs(y - middle.y) - (PERSON_HEIGHT / 2 - CORNER);
  return Math.hypot(Math.max(dx, 0), Math.max(dy, 0)) + Math.min(Math.max(dx, dy), 0) - CORNER - PADDING;
}

function distanceToLine(x: number, y: number, from: Point, to: Point): number {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const along = ((x - from.x) * dx + (y - from.y) * dy) / (dx * dx + dy * dy || 1);
  const t = Math.min(1, Math.max(0, along));
  return Math.hypot(x - from.x - t * dx, y - from.y - t * dy);
}

/** How deep inside the shape each point of a grid is. 0 is on the edge, and points outside are below 0. */
interface Grid {
  depths: Float64Array;
  columns: number;
  rows: number;
  cell: number;
  /** How far the grid starts before the top left of the group. */
  margin: number;
}

/** The depth of points far inside. Those far outside have the opposite. */
const DEEPEST = 3;

/** Melts bubbles and bridges together into one shape. */
function melt(middles: Point[]): Grid {
  const margin = PADDING + REACH + 4 * CELL;
  const width = Math.max(...middles.map((p) => p.x)) + PERSON_WIDTH / 2 + 2 * margin;
  const height = Math.max(...middles.map((p) => p.y)) + PERSON_HEIGHT / 2 + 2 * margin;
  let cell = CELL;
  while ((width / cell) * (height / cell) > MOST_POINTS) cell *= 2;
  const columns = Math.ceil(width / cell) + 1;
  const rows = Math.ceil(height / cell) + 1;

  // Every shape adds to the points near it, most of all inside it. Points that reach 1 are inside the outline.
  // Adding them up is what rounds off the corners where shapes meet.
  const totals = new Float64Array(columns * rows);
  const spread = (from: Point, to: Point, sizeX: number, sizeY: number, amount: (x: number, y: number) => number) => {
    const reachX = sizeX + REACH;
    const reachY = sizeY + REACH;
    const [upper, lower] = from.y <= to.y ? [from, to] : [to, from];
    const firstRow = Math.max(0, Math.floor((upper.y - reachY + margin) / cell));
    const lastRow = Math.min(rows - 1, Math.ceil((lower.y + reachY + margin) / cell));
    for (let row = firstRow; row <= lastRow; row++) {
      // Only the part of a long slanted bridge near this row matters.
      const y = row * cell - margin;
      const xAt = (wanted: number) => {
        const t = (Math.min(lower.y, Math.max(upper.y, wanted)) - upper.y) / (lower.y - upper.y);
        return upper.x + t * (lower.x - upper.x);
      };
      const ends = lower.y === upper.y ? [upper.x, lower.x] : [xAt(y - reachY), xAt(y + reachY)];
      const firstColumn = Math.max(0, Math.floor((Math.min(...ends) - reachX + margin) / cell));
      const lastColumn = Math.min(columns - 1, Math.ceil((Math.max(...ends) + reachX + margin) / cell));
      for (let column = firstColumn; column <= lastColumn; column++) {
        totals[row * columns + column]! += amount(column * cell - margin, y);
      }
    }
  };
  for (const middle of middles) {
    spread(middle, middle, PERSON_WIDTH / 2 + PADDING, PERSON_HEIGHT / 2 + PADDING, (x, y) =>
      Math.exp(-distanceToBubble(x, y, middle) / SOFTNESS),
    );
  }
  for (const { points, halfWidth, strength } of bridgesBetween(middles)) {
    const size = Math.max(halfWidth, 1.5 * cell); // never so narrow that it slips between the points of a coarse grid
    for (let i = 1; i < points.length; i++) {
      const [from, to] = [points[i - 1]!, points[i]!];
      spread(from, to, size, size, (x, y) => strength * Math.exp((size - distanceToLine(x, y, from, to)) / SOFTNESS));
    }
  }
  const depths = totals.map((total) => Math.min(DEEPEST, Math.max(-DEEPEST, Math.log(total))));
  return { depths, columns, rows, cell, margin };
}

/**
 * Fills every space that has the shape on two opposite sides, until there are none left.
 *
 * A filled point becomes as deep as the shallower of the deepest points on either side of it. Near the end of an
 * inlet that fades out just as the shape next to it does, so the new edge is as smooth as the old ones.
 */
function fillBetween({ depths, columns, rows }: Grid): void {
  const before = new Float64Array(Math.max(columns, rows));
  const fillLines = (lines: number, lineStep: number, length: number, step: number): boolean => {
    let hasChanged = false;
    for (let line = 0; line < lines; line++) {
      const start = line * lineStep;
      let deepest = -DEEPEST;
      for (let i = 0; i < length; i++) {
        deepest = Math.max(deepest, depths[start + i * step]!);
        before[i] = deepest;
      }
      deepest = -DEEPEST;
      for (let i = length - 1; i >= 0; i--) {
        const key = start + i * step;
        deepest = Math.max(deepest, depths[key]!);
        const filled = Math.min(before[i]!, deepest);
        if (filled > depths[key]!) {
          depths[key] = filled;
          hasChanged = true;
        }
      }
    }
    return hasChanged;
  };
  // Filling a row can leave something to fill in a column, and the other way around.
  let isDone = false;
  while (!isDone) {
    const acrossChanged = fillLines(rows, columns, columns, 1);
    const downChanged = fillLines(columns, 1, rows, columns);
    isDone = !acrossChanged && !downChanged;
  }
}

/** Rounds off the corners that filling leaves, by averaging every point with those around it. */
function roundCorners(grid: Grid): void {
  const { columns, rows, cell } = grid;
  const size = Math.ceil((2.5 * ROUNDING) / cell);
  const weights = Array.from({ length: 2 * size + 1 }, (_, i) => Math.exp(-((((i - size) * cell) / ROUNDING) ** 2) / 2));
  const sum = weights.reduce((a, b) => a + b, 0);
  const average = (from: Float64Array, length: number, step: number, placeOf: (key: number) => number) =>
    from.map((_, key) => {
      const place = placeOf(key);
      let total = 0;
      for (let i = -size; i <= size; i++) {
        const isOnGrid = place + i >= 0 && place + i < length;
        total += weights[i + size]! * (isOnGrid ? from[key + i * step]! : -DEEPEST);
      }
      return total / sum;
    });
  const across = average(grid.depths, columns, 1, (key) => key % columns);
  grid.depths = average(across, rows, columns, (key) => Math.floor(key / columns));
}

/** Follows the edge of the shape, where the depth is 0. */
function followEdge({ depths, columns, rows, cell, margin }: Grid): Point[][] {
  // Every side between two neighboring points has a number: even ones go right from a point, and odd ones down.
  const crossing = (side: number): Point => {
    const key = Math.floor(side / 2);
    const [a, b] = [depths[key]!, depths[key + (side % 2 === 0 ? 1 : columns)]!];
    const t = a / (a - b);
    const x = (key % columns) + (side % 2 === 0 ? t : 0);
    const y = Math.floor(key / columns) + (side % 2 === 0 ? 0 : t);
    return { x: x * cell - margin, y: y * cell - margin };
  };

  // The edge crosses a side when only one of its ends is inside. In each square, crossings are joined so that the
  // outside is always on the same hand, which makes every crossing lead to exactly one other.
  const next = new Map<number, number>();
  for (let row = 0; row < rows - 1; row++) {
    for (let column = 0; column < columns - 1; column++) {
      const key = row * columns + column;
      const inside = [key, key + 1, key + 1 + columns, key + columns].map((corner) => depths[corner]! >= 0);
      if (inside.every((value) => value === inside[0])) continue;
      const sides = [key * 2, (key + 1) * 2 + 1, (key + columns) * 2, key * 2 + 1];
      for (let i = 0; i < 4; i++) {
        if (!inside[i] || inside[(i + 1) % 4]) continue;
        let end = (i + 1) % 4;
        while (!inside[(end + 1) % 4]) end = (end + 1) % 4;
        next.set(sides[i]!, sides[end]!);
      }
    }
  }

  const loops: Point[][] = [];
  for (const start of next.keys()) {
    const loop: Point[] = [];
    let side: number | undefined = start;
    while (side !== undefined && next.has(side)) {
      loop.push(crossing(side));
      const following = next.get(side);
      next.delete(side);
      side = following;
    }
    loops.push(loop);
  }
  return loops;
}

/** Traces the outline of people whose positions are measured from the top left of the group. */
function trace(positions: Point[]): Outline {
  const grid = melt(positions.map((p) => ({ x: p.x + PERSON_WIDTH / 2, y: p.y + PERSON_HEIGHT / 2 })));
  fillBetween(grid);
  roundCorners(grid);
  fillBetween(grid); // rounding can leave the faintest of dents
  const loops = followEdge(grid);
  return { loops, top: topOf(loops[0]!) };
}

/** How quickly lower edges stop counting as the top: by this much lower, an edge counts for about a third. */
const TOP_FADE = 25;

/**
 * The middle of the highest edge. Slightly lower parts count for less instead of not at all, so that the name tag
 * glides along the outline from one person to another as they pass each other, rather than jumping.
 */
function topOf(loop: Point[]): Point {
  const highest = loop.reduce((y, point) => Math.min(y, point.y), Infinity);
  let [sum, sumX] = [0, 0];
  loop.forEach((a, i) => {
    const b = loop[(i + 1) % loop.length]!;
    const weight = Math.abs(b.x - a.x) * Math.exp((highest - (a.y + b.y) / 2) / TOP_FADE);
    sum += weight;
    sumX += (weight * (a.x + b.x)) / 2;
  });
  const x = sumX / sum;
  const heights = loop.flatMap((a, i) => {
    const b = loop[(i + 1) % loop.length]!;
    return a.x > x !== b.x > x ? [a.y + ((x - a.x) / (b.x - a.x)) * (b.y - a.y)] : [];
  });
  return { x, y: Math.min(...heights) };
}

const MOST_REMEMBERED = 60;
const remembered = new Map<string, Outline>();

/**
 * A smooth outline that follows where these bubbles are, in one connected piece. Space between two opposite sides is
 * filled, so there are no inlets or holes. Expects at least one position.
 * Moving everyone together moves the outline without changing it.
 */
export function outlineAround(positions: Point[]): Outline {
  const left = Math.min(...positions.map((p) => p.x));
  const top = Math.min(...positions.map((p) => p.y));
  const relative = positions
    .map((p) => ({ x: Math.round(p.x - left), y: Math.round(p.y - top) }))
    .sort((a, b) => a.x - b.x || a.y - b.y);

  // Drawing happens many times during a drag, mostly with the same people in the same places.
  const key = relative.map(({ x, y }) => `${x} ${y}`).join();
  const outline = remembered.get(key) ?? trace(relative);
  remembered.delete(key);
  remembered.set(key, outline);
  if (remembered.size > MOST_REMEMBERED) remembered.delete(remembered.keys().next().value!);

  const shift = (p: Point): Point => ({ x: p.x + left, y: p.y + top });
  return { loops: outline.loops.map((loop) => loop.map(shift)), top: shift(outline.top) };
}

export function isInOutline({ loops }: Outline, { x, y }: Point): boolean {
  let inside = false;
  for (const loop of loops) {
    loop.forEach((a, i) => {
      const b = loop[(i + 1) % loop.length]!;
      if (a.y > y !== b.y > y && x < a.x + ((y - a.y) / (b.y - a.y)) * (b.x - a.x)) inside = !inside;
    });
  }
  return inside;
}

/** An SVG path that curves smoothly past every point. */
export function outlinePath({ loops }: Outline): string {
  const text = (p: Point) => `${p.x.toFixed(1)} ${p.y.toFixed(1)}`;
  const between = (a: Point, b: Point) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
  return loops
    .map((loop) => {
      const curves = loop.map((point, i) => `Q ${text(point)} ${text(between(point, loop[(i + 1) % loop.length]!))}`);
      return `M ${text(between(loop.at(-1)!, loop[0]!))} ${curves.join(' ')} Z`;
    })
    .join(' ');
}
