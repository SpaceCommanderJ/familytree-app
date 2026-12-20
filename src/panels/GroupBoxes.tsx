import { groupColor } from '../canvas/GroupNode';
import { GROUP_TEMPLATES, nextColor } from '../model/groups';
import { useTreeStore } from '../store/treeStore';
import { Modal } from './Modal';

/** Asks what kind of group to add. */
export function AddGroupBox({ onPick, onClose }: { onPick: (name: string, color: string) => void; onClose: () => void }) {
  const groups = useTreeStore((state) => state.tree.family.groups);
  const choices = [
    ...GROUP_TEMPLATES.map(({ name, color }) => ({ label: name, name, color })),
    { label: 'Something else', name: 'New group', color: nextColor(groups) },
  ];
  return (
    <Modal titleId="add-group-title" onClose={onClose}>
      <h2 id="add-group-title">What group would you like to add?</h2>
      <div className="modal-choices">
        {choices.map(({ label, name, color }) => (
          <button key={label} type="button" className="modal-choice" onClick={() => onPick(name, color)}>
            <span className="choice-circle" style={groupColor(color)} />
            {label}
          </button>
        ))}
      </div>
      <button type="button" className="button" onClick={onClose}>
        Never mind
      </button>
    </Modal>
  );
}

/** Asks whether someone who was just dragged into a circle should join that group. */
export function JoinGroupBox() {
  const offer = useTreeStore((state) => state.offer);
  const person = useTreeStore((state) => state.tree.family.people.find((p) => p.id === offer?.personId));
  const group = useTreeStore((state) => state.tree.family.groups.find((g) => g.id === offer?.groupIds[0]));
  const { answerOffer } = useTreeStore.getState();
  if (!person || !group) return null;

  return (
    // The key gives each group its own box when someone lands in several circles at once.
    <Modal key={group.id} titleId="join-title" onClose={() => answerOffer(false)}>
      <h2 id="join-title">
        Add {person.name} to {group.name}?
      </h2>
      <div className="row centered">
        <button type="button" className="button" onClick={() => answerOffer(false)}>
          No, just moving
        </button>
        <button type="button" className="button primary" autoFocus onClick={() => answerOffer(true)}>
          Yes, add
        </button>
      </div>
    </Modal>
  );
}
