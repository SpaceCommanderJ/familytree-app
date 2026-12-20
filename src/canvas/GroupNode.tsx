import { NodeResizer, ViewportPortal, type Node, type NodeProps } from '@xyflow/react';
import { memo, type CSSProperties } from 'react';
import { GROUP_CORNER, MIN_GROUP_SIZE } from '../model/layout';
import { outlinePath } from '../model/outline';
import type { DrawnShape } from '../model/shapes';
import type { Group, Point } from '../model/types';
import { useTreeStore } from '../store/treeStore';

/** `tag` is where the name tag goes, measured from the node. Unset means the middle of the top edge. */
export type GroupNodeType = Node<{ group: Group; tag?: Point }, 'familyGroup'>;

export const groupColor = (color: string) => ({ '--group': color }) as CSSProperties;

/**
 * The parts of a group you can grab: its name tag, and corners for resizing while it is chosen.
 * The rest lets clicks through, so dragging inside a big circle still slides the whole view.
 */
export const GroupNode = memo(function GroupNode({ id, data, selected }: NodeProps<GroupNodeType>) {
  const { group, tag } = data;
  return (
    <>
      <NodeResizer
        isVisible={selected && group.shape !== 'snug'}
        minWidth={MIN_GROUP_SIZE}
        minHeight={MIN_GROUP_SIZE}
        onResizeEnd={(_event, { x, y, width, height }) =>
          useTreeStore.getState().resizeGroup(id, { x, y, width, height })
        }
      />
      <div
        className={selected ? 'group-name selected' : 'group-name'}
        style={{ ...groupColor(group.color), ...(tag && { left: tag.x, top: tag.y }) }}
      >
        {group.name}
      </div>
    </>
  );
});

export interface GroupDrawing {
  group: Group;
  shape: DrawnShape;
  selected: boolean;
}

/** The shapes themselves, drawn behind the lines and the bubbles. */
export function GroupShapes({ drawings }: { drawings: GroupDrawing[] }) {
  return (
    <ViewportPortal>
      {drawings.map(({ group, shape, selected }) => {
        const className = `${shape.kind === 'snug' ? 'group-outline' : 'group-circle'}${selected ? ' selected' : ''}`;
        if (shape.kind === 'snug') {
          return (
            <svg key={group.id} className={className} style={groupColor(group.color)} aria-hidden="true">
              <path d={outlinePath(shape.outline)} />
            </svg>
          );
        }
        const { x, y, width, height } = shape.box;
        return (
          <div
            key={group.id}
            className={className}
            style={{
              ...groupColor(group.color),
              width,
              height,
              borderRadius: shape.kind === 'rectangle' ? GROUP_CORNER : undefined,
              transform: `translate(${x}px, ${y}px)`,
            }}
          />
        );
      })}
    </ViewportPortal>
  );
}
