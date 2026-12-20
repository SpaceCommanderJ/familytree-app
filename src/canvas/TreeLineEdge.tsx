import { BaseEdge, type Edge, type EdgeProps } from '@xyflow/react';
import { createContext, useContext } from 'react';
import { strokeFor, TREE_COLOR } from './lineStyles';
import { ARROW_LENGTH, arrowheadPath } from './sharedRoute';
import type { TreeEdge } from './treeEdges';
import { roundedPath, type FamilyRoute } from './treeRoutes';

export type TreeLineEdgeType = Edge<{ part: TreeEdge }, 'treeLine'>;

/** Where every family's lines go right now. They are planned together, so no edge can work out its own. */
export const TreeRoutes = createContext<ReadonlyMap<string, FamilyRoute>>(new Map());

/** A bracket, or the line to one child, in the "Family tree" style. */
export function TreeLineEdge({ data }: EdgeProps<TreeLineEdgeType>) {
  const route = useContext(TreeRoutes).get(data?.part.familyId ?? '');
  if (!route || !data) return null;
  const { childId, line } = data.part;
  const branch = childId === undefined ? undefined : route.branches.get(childId);
  const lines = branch?.lines ?? (childId === undefined ? route.bracket : []);
  if (lines.length === 0) return null;

  const drawn = [...lines];
  let arrowhead: string | null = null;
  if (branch?.hasArrow) {
    const last = lines.at(-1)!;
    const tip = last.at(-1)!;
    const before = last.at(-2)!;
    const base = {
      x: tip.x - Math.sign(tip.x - before.x) * ARROW_LENGTH,
      y: tip.y - Math.sign(tip.y - before.y) * ARROW_LENGTH,
    };
    drawn[drawn.length - 1] = [...last.slice(0, -1), base];
    arrowhead = arrowheadPath(tip, base);
  }
  return (
    <>
      <BaseEdge
        path={drawn.map((points) => roundedPath(points, route.gaps)).join(' ')}
        style={strokeFor(line, 'tree')}
        interactionWidth={22}
      />
      {arrowhead && <path d={arrowhead} fill={TREE_COLOR} />}
    </>
  );
}
