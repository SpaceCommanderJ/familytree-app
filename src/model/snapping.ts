import { shareParentLines } from './parentLines';
import type { Id, Point, Relationship } from './types';

/** How close someone has to come before they snap, in pixels on the screen. */
export const SNAP_DISTANCE = 8;

/** A line to draw between the two spots that are in line. Like positions, these are the top left of a bubble. */
export interface Guide {
  from: Point;
  to: Point;
}

export interface Snap {
  position: Point;
  guides: Guide[];
}

/** The parents a child can be centered under: couples first, or else the only two parents. */
export function parentPairs(relationships: Relationship[], childId: Id): [Id, Id][] {
  const { couples, single } = shareParentLines(relationships);
  const pairs = couples.flatMap(({ children }) =>
    children
      .filter((child) => child.childId === childId)
      .map(({ lines: [a, b] }): [Id, Id] => [a.parentId, b.parentId]),
  );
  const others = [...new Set(single.filter((line) => line.childId === childId).map((line) => line.parentId))];
  return pairs.length === 0 && others.length === 2 ? [[others[0]!, others[1]!]] : pairs;
}

/** Whether the arrow from between these two goes down, rather than to the side. */
export const isSideBySide = (a: Point, b: Point) => Math.abs(a.x - b.x) >= Math.abs(a.y - b.y);

/**
 * Moves someone into line with the others when they are within `distance`, separately for each direction.
 * All points are positions on the canvas, so `distance` has to allow for zooming.
 */
export function snapIntoLine(position: Point, others: Point[], parents: [Point, Point][], distance: number): Snap {
  const middles = parents.map(([a, b]) => ({ spot: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, down: isSideBySide(a, b) }));

  const nearest = (axis: 'x' | 'y', across: 'x' | 'y'): Point | undefined => {
    // Between parents comes first, then the person standing closest.
    const spots = [
      ...middles.filter(({ down }) => down === (axis === 'x')).map(({ spot }) => spot),
      ...[...others].sort((a, b) => Math.abs(a[across] - position[across]) - Math.abs(b[across] - position[across])),
    ];
    let best: Point | undefined;
    for (const spot of spots) {
      const gap = Math.abs(spot[axis] - position[axis]);
      if (gap <= distance && (!best || gap < Math.abs(best[axis] - position[axis]))) best = spot;
    }
    return best;
  };

  const column = nearest('x', 'y');
  const row = nearest('y', 'x');
  const to = { x: column?.x ?? position.x, y: row?.y ?? position.y };
  return { position: to, guides: [column, row].flatMap((from) => (from ? [{ from, to }] : [])) };
}
