import { Handle, Position, type Node, type NodeProps } from '@xyflow/react';
import { memo } from 'react';
import type { Group, Person } from '../model/types';
import { useViewStore } from '../store/viewStore';
import { Avatar } from './Avatar';
import { groupColor } from './GroupNode';

export type PersonNodeType = Node<{ person: Person; groups: Group[]; kin?: string }, 'person'>;

export const PersonNode = memo(function PersonNode({ data, selected }: NodeProps<PersonNodeType>) {
  const { person, groups, kin } = data;
  const showNames = useViewStore((view) => view.showNames);
  const showCallNames = useViewStore((view) => view.showCallNames);
  return (
    <div className={selected ? 'person-node selected' : 'person-node'}>
      <Avatar person={person} />
      {showNames && <div className="person-name">{person.name}</div>}
      {showCallNames && person.relationshipLabel && <div className="person-label">{person.relationshipLabel}</div>}
      {kin && <div className="kin-tag">{kin}</div>}

      {/* Shows which groups they belong to, wherever their bubble happens to be. */}
      <div className="group-dots">
        {groups.map((group) => (
          <span key={group.id} className="group-dot" style={groupColor(group.color)} title={group.name} />
        ))}
      </div>

      {/* Covers the whole bubble, so a line can be dropped anywhere on it. */}
      <Handle type="target" position={Position.Top} className="drop-area" isConnectableStart={false} />
      <Handle type="source" position={Position.Right} className="link-knob" title="Drag to someone to connect them">
        <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">
          <path
            d="M10 14a5 5 0 0 0 7.1 0l3-3a5 5 0 0 0-7.1-7.1l-1.3 1.3M14 10a5 5 0 0 0-7.1 0l-3 3a5 5 0 0 0 7.1 7.1l1.3-1.3"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
            strokeLinecap="round"
          />
        </svg>
      </Handle>
    </div>
  );
});
