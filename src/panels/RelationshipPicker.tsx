import { Avatar } from '../canvas/Avatar';
import { LineSample, lineKeyOf } from '../canvas/lineStyles';
import { choicesFor, describeRelationship, findBetween, isPossible, isSameRelationship } from '../model/relationships';
import type { Person } from '../model/types';
import { useTreeStore } from '../store/treeStore';
import { Modal } from './Modal';

export function RelationshipPicker() {
  const pair = useTreeStore((state) => state.connecting);
  const people = useTreeStore((state) => state.tree.family.people);
  const a = people.find((person) => person.id === pair?.[0]);
  const b = people.find((person) => person.id === pair?.[1]);
  return a && b ? <PickerDialog a={a} b={b} /> : null;
}

function PickerDialog({ a, b }: { a: Person; b: Person }) {
  const family = useTreeStore((state) => state.tree.family);
  const { setRelationship, removeRelationship, stopConnecting } = useTreeStore.getState();


  const existing = findBetween(family.relationships, a.id, b.id);
  const nameOf = (id: string) => (id === a.id ? a.name : b.name);
  const choices = choicesFor(a.id, b.id).map((choice) => ({ choice, possible: isPossible(family, choice) }));

  return (
    <Modal titleId="picker-title" onClose={stopConnecting}>
      <div className="picker-people" aria-hidden="true">
        <Avatar person={a} />
        <Avatar person={b} />
      </div>
      <h2 id="picker-title">
        How are {a.name} and {b.name} related?
      </h2>

      <div className="modal-choices">
        {choices.map(({ choice, possible }) => {
          const current = existing !== undefined && isSameRelationship(existing, choice);
          const text = describeRelationship(choice, nameOf);
          return (
            <button
              key={text}
              type="button"
              className="modal-choice"
              aria-pressed={current}
              disabled={!possible}
              onClick={() => setRelationship(choice)}
            >
              <LineSample line={lineKeyOf(choice)} />
              {text}
            </button>
          );
        })}
      </div>
      {choices.some(({ possible }) => !possible) && (
        <p className="modal-note">Gray choices don't fit with the parents already in your tree.</p>
      )}

      <div className="row">
        <button type="button" className="button" onClick={stopConnecting}>
          Never mind
        </button>
        {existing && (
          <button type="button" className="button danger" onClick={() => removeRelationship(existing.id)}>
            Remove this line
          </button>
        )}
      </div>
    </Modal>
  );
}
