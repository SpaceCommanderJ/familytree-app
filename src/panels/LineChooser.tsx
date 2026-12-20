import { LineSample, lineKeyOf } from '../canvas/lineStyles';
import { findBetween } from '../model/relationships';
import { useTreeStore } from '../store/treeStore';
import { Modal } from './Modal';

/** Some lines stand for several relationships, so this asks which one to change before the picker opens. */
export function LineChooser() {
  const pairs = useTreeStore((state) => state.choosing);
  const { people, relationships } = useTreeStore((state) => state.tree.family);
  const { startConnecting, stopConnecting } = useTreeStore.getState();
  if (!pairs) return null;

  const nameOf = (id: string) => people.find((person) => person.id === id)?.name ?? '';
  const lineFor = (a: string, b: string) => {
    const rel = findBetween(relationships, a, b);
    return rel ? lineKeyOf(rel) : 'parent';
  };
  return (
    <Modal titleId="chooser-title" onClose={stopConnecting}>
      <h2 id="chooser-title">Which line would you like to change?</h2>
      <div className="modal-choices">
        {pairs.map(([a, b]) => (
          <button key={`${a} ${b}`} type="button" className="modal-choice" onClick={() => startConnecting(a, b)}>
            <LineSample line={lineFor(a, b)} />
            {nameOf(a)} and {nameOf(b)}
          </button>
        ))}
      </div>
      <button type="button" className="button" onClick={stopConnecting}>
        Never mind
      </button>
    </Modal>
  );
}
