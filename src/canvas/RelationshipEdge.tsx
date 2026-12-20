import { BaseEdge, useNodesStore, type Edge, type EdgeProps } from '@xyflow/react';
import { useShallow } from 'zustand/react/shallow';
import { AVATAR_CENTER, AVATAR_RADIUS } from '../model/layout';
import type { SharedChild } from '../model/parentLines';
import type { Id, Point, Relationship } from '../model/types';
import { LINE_STYLES, lineKeyOf, strokeFor } from './lineStyles';
import { ARROW_LENGTH, arrowheadPath, planSharedRoute } from './sharedRoute';

export type RelationshipEdgeType = Edge<{ rel: Relationship }, 'relationship'>;

/** One child's branch of an arrow shared by two parents. Its source and target are the first parent and the child. */
export type SharedParentEdgeType = Edge<{ child: SharedChild; otherParentId: Id; childIds: Id[] }, 'sharedParent'>;

/** Where the middle of each person's photo is right now, even during a drag. Null for anyone not on the canvas yet. */
function usePhotoCenters(ids: Id[]): (Point | null)[] {
  const numbers = useNodesStore(
    useShallow((state) =>
      ids.flatMap((id) => {
        const position = state.nodeLookup.get(id)?.internals.positionAbsolute;
        return position ? [position.x + AVATAR_CENTER.x, position.y + AVATAR_CENTER.y] : [null, null];
      }),
    ),
  );
  return ids.map((_id, i) => {
    const x = numbers[i * 2];
    const y = numbers[i * 2 + 1];
    return typeof x === 'number' && typeof y === 'number' ? { x, y } : null;
  });
}

/** Lines run between the middles of the photos, behind the bubbles, so they stay tidy wherever people are dragged. */
export function RelationshipEdge({ source, target, data }: EdgeProps<RelationshipEdgeType>) {
  const [a, b] = usePhotoCenters([source, target]);
  if (!a || !b || !data) return null;

  const distance = Math.hypot(b.x - a.x, b.y - a.y);
  if (distance < 1) return null;

  const stroke = strokeFor(lineKeyOf(data.rel));
  if (data.rel.type === 'sibling') {
    return <BaseEdge path={archPath(a, b, distance)} style={stroke} interactionWidth={30} />;
  }
  if (data.rel.type === 'partner') {
    return <BaseEdge path={`M ${a.x} ${a.y} L ${b.x} ${b.y}`} style={stroke} interactionWidth={30} />;
  }
  return <ParentArrow from={[a]} to={b} />;
}

/** Two parents' arrow to one child. Children of the same couple start from the same stem. */
export function SharedParentEdge({ source, target, data }: EdgeProps<SharedParentEdgeType>) {
  const childIds = data?.childIds ?? [];
  const [a, b, ...centers] = usePhotoCenters([source, data?.otherParentId ?? source, ...childIds]);
  const child = centers[childIds.indexOf(target)];
  if (!a || !b || !child) return null;

  const { start, fork } = planSharedRoute(a, b, centers.filter((center) => center !== null));
  if (childIds.length === 1) return <ParentArrow from={[start, fork]} to={child} />;
  return (
    <>
      {/* The stem belongs to all the children, so it is drawn once and can't be clicked. */}
      {childIds[0] === target && (
        <path
          className="shared-stem"
          d={`M ${start.x} ${start.y} L ${fork.x} ${fork.y}`}
          style={strokeFor('parent')}
        />
      )}
      <ParentArrow from={[fork]} to={child} />
    </>
  );
}

/** A line through the given points that stops at the edge of the child's photo with an arrowhead. */
function ParentArrow({ from, to }: { from: Point[]; to: Point }) {
  const last = from.at(-1)!;
  const distance = Math.hypot(to.x - last.x, to.y - last.y);
  if (distance < 1) return null;

  const ux = (to.x - last.x) / distance;
  const uy = (to.y - last.y) / distance;
  const along = (d: number): Point => ({ x: to.x - ux * d, y: to.y - uy * d });
  const tip = along(AVATAR_RADIUS + 2);
  const base = along(AVATAR_RADIUS + 2 + ARROW_LENGTH);
  const line = [...from, base].map(({ x, y }) => `${x} ${y}`).join(' L ');
  return (
    <>
      <BaseEdge path={`M ${line}`} style={{ ...strokeFor('parent'), strokeLinejoin: 'round' }} interactionWidth={30} />
      <path d={arrowheadPath(tip, base)} fill={LINE_STYLES.parent.color} />
    </>
  );
}

/** An arch that rises far enough to pass over people standing between two siblings. */
function archPath(a: Point, b: Point, distance: number): string {
  const [left, right] = a.x <= b.x ? [a, b] : [b, a];
  const rise = Math.min(130, Math.max(40, distance * 0.2));
  // A curve only reaches halfway to its control point, hence the 2.
  const x = (a.x + b.x) / 2 + ((right.y - left.y) / distance) * rise * 2;
  const y = (a.y + b.y) / 2 - ((right.x - left.x) / distance) * rise * 2;
  return `M ${a.x} ${a.y} Q ${x} ${y} ${b.x} ${b.y}`;
}
