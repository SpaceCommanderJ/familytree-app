import { AVATAR_RADIUS } from '../model/layout';
import type { Point } from '../model/types';

/** Length of an arrowhead. */
export const ARROW_LENGTH = 22;

/** The outline of an arrowhead from the end of its line to its tip. */
export function arrowheadPath(tip: Point, base: Point): string {
  const ux = (tip.x - base.x) / ARROW_LENGTH;
  const uy = (tip.y - base.y) / ARROW_LENGTH;
  return `M ${tip.x} ${tip.y} L ${base.x - uy * 11} ${base.y + ux * 11} L ${base.x + uy * 11} ${base.y - ux * 11} Z`;
}

/** How close a line may pass to the middle of a photo it doesn't belong to. */
const CLEARANCE = AVATAR_RADIUS + 8;
/** The shortest distance from the middle of a child's photo that leaves room for an arrowhead. */
const ARROW_ROOM = AVATAR_RADIUS + ARROW_LENGTH + 6;
/** Stem lengths to try when the natural one would run behind a photo. The first just clears a photo. */
const STEM_LENGTHS = [110, 75, 40, 160, 220, 300];

export interface SharedRoute {
  /** The middle of the partner line. */
  start: Point;
  /** Where the stem ends and the branches begin. For an only child this is just a bend, or the start itself. */
  fork: Point;
}

function distanceToSegment(point: Point, from: Point, to: Point): number {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const lengthSquared = dx * dx + dy * dy;
  const along = lengthSquared === 0 ? 0 : ((point.x - from.x) * dx + (point.y - from.y) * dy) / lengthSquared;
  const t = Math.min(1, Math.max(0, along));
  return Math.hypot(point.x - from.x - t * dx, point.y - from.y - t * dy);
}

/**
 * Plans the lines from a couple to their children. All points are the middles of photos. Expects at least one child.
 *
 * An only child gets a straight line when nothing is in the way. Otherwise the stem leaves the partner line at a
 * right angle, on the children's side, which also steers it around the parents when they are stacked above each other.
 */
export function planSharedRoute(a: Point, b: Point, children: Point[]): SharedRoute {
  const start = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };

  // A right angle to the partner line, pointing down, or to the right when the partners are stacked.
  const apart = Math.hypot(b.x - a.x, b.y - a.y);
  let across = apart < 1 ? { x: 0, y: 1 } : { x: (a.y - b.y) / apart, y: (b.x - a.x) / apart };
  if (across.y < 0 || (across.y === 0 && across.x < 0)) across = { x: -across.x, y: -across.y };

  // How far each child is from the partner line. Turn around if most of them are on the other side.
  let depths = children.map((child) => (child.x - start.x) * across.x + (child.y - start.y) * across.y);
  if (depths.reduce((sum, depth) => sum + depth, 0) < 0) {
    across = { x: -across.x, y: -across.y };
    depths = depths.map((depth) => -depth);
  }
  const stem = (length: number): Point => ({ x: start.x + across.x * length, y: start.y + across.y * length });

  /** Counts the photos that lines would run behind, and arrowheads that wouldn't fit. */
  const problems = (fork: Point): number => {
    let count = 0;
    for (const parent of [a, b]) {
      if (distanceToSegment(parent, start, fork) < CLEARANCE) count++;
      for (const child of children) if (distanceToSegment(parent, fork, child) < CLEARANCE) count++;
    }
    for (const child of children) {
      if (Math.hypot(child.x - fork.x, child.y - fork.y) < ARROW_ROOM) count++;
      for (const other of children) {
        if (other !== child && distanceToSegment(other, fork, child) < CLEARANCE) count++;
      }
    }
    return count;
  };

  const natural = children.length === 1 ? 0 : Math.max(40, Math.min(...depths) * 0.4);
  const forks = [natural, ...STEM_LENGTHS, ...STEM_LENGTHS.map((length) => -length)].map(stem);

  let best = forks[0]!;
  let fewest = problems(best);
  for (const fork of forks) {
    if (fewest === 0) break;
    const count = problems(fork);
    if (count < fewest) {
      best = fork;
      fewest = count;
    }
  }
  return { start, fork: best };
}
