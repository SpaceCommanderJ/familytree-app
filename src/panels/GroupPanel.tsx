import { groupColor } from '../canvas/GroupNode';
import { GROUP_COLORS } from '../model/groups';
import type { Group, GroupShape } from '../model/types';
import { useTreeStore } from '../store/treeStore';
import { MemberToggle, NameField, Panel, RemoveButton } from './Panel';

const SHAPES: { value: GroupShape; label: string }[] = [
  { value: 'oval', label: 'Oval' },
  { value: 'rectangle', label: 'Rectangle' },
  { value: 'snug', label: 'Snug outline' },
];

export function GroupPanel() {
  const group = useTreeStore((state) => state.tree.family.groups.find((g) => g.id === state.selectedId));
  // The key gives each group a fresh form.
  return group ? <GroupForm key={group.id} group={group} /> : null;
}

function GroupForm({ group }: { group: Group }) {
  const people = useTreeStore((state) => state.tree.family.people);
  const { updateGroup, setShape, removeGroup, fitGroup, setMembership } = useTreeStore.getState();

  return (
    <Panel title={group.name}>
      <NameField name={group.name} onChange={(name) => updateGroup(group.id, { name })} />

      <fieldset className="field">
        <legend>Color</legend>
        <div className="swatches">
          {GROUP_COLORS.map(({ value, name }) => (
            <button
              key={value}
              type="button"
              className="swatch"
              style={groupColor(value)}
              aria-label={name}
              aria-pressed={group.color === value}
              onClick={() => updateGroup(group.id, { color: value })}
            />
          ))}
        </div>
      </fieldset>

      <fieldset className="field">
        <legend>Shape</legend>
        <div className="choices">
          {SHAPES.map(({ value, label }) => (
            <label key={value} className="choice">
              <input
                type="radio"
                name="shape"
                checked={(group.shape ?? 'oval') === value}
                onChange={() => setShape(group.id, value)}
              />
              {label}
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset className="field">
        <legend>Who is in this group?</legend>
        {people.length === 0 && <span className="modal-note">Add some people first.</span>}
        {people.map((person) => {
          const isOn = group.memberIds.includes(person.id);
          return (
            <MemberToggle key={person.id} isOn={isOn} onToggle={() => setMembership(group.id, person.id, !isOn)}>
              {person.name}
            </MemberToggle>
          );
        })}
      </fieldset>

      {group.shape !== 'snug' && (
        <button
          type="button"
          className="button"
          disabled={group.memberIds.length === 0}
          onClick={() => fitGroup(group.id)}
        >
          Fit shape around them
        </button>
      )}
      <RemoveButton
        label="Remove group"
        question={`Remove ${group.name}? The people in it will stay.`}
        onRemove={() => removeGroup(group.id)}
      />
    </Panel>
  );
}
