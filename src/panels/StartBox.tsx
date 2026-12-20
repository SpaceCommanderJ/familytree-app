import { useRef, type ChangeEvent } from 'react';
import { treeFromText } from '../lib/fileIO';
import { TreeFileError } from '../model/validate';
import { emptyTree, exampleTree, useTreeStore } from '../store/treeStore';
import { Modal } from './Modal';

const UNDO_TIP = 'Click Undo to go back to the tree you had before.';

const OPEN_EXAMPLE = 'open the example family';

/** Chooses which tree to work on. Greets people on their first visit and opens from the toolbar after that. */
export function StartBox() {
  const box = useTreeStore((state) => state.startBox);
  const notice = useTreeStore((state) => state.notice);
  const { openTree, setStartBox, setNotice } = useTreeStore.getState();
  const fileInput = useRef<HTMLInputElement>(null);
  if (!box) return null;

  const isWelcome = box === 'welcome';
  const tip = isWelcome ? undefined : UNDO_TIP;

  const onPick = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = ''; // lets the same file be picked again
    if (!file) return;
    try {
      openTree(treeFromText(await file.text()), `open ${file.name}`, `Opened ${file.name}. ${tip ?? ''}`);
    } catch (error) {
      const reason = error instanceof TreeFileError ? error.message : "The file couldn't be read.";
      setStartBox(null);
      setNotice({ text: `${file.name} wasn't opened. ${reason}`, isProblem: true });
    }
  };

  return (
    <Modal
      titleId="start-title"
      onClose={() => (isWelcome ? openTree(exampleTree(), OPEN_EXAMPLE) : setStartBox(null))}
    >
      <h2 id="start-title">{isWelcome ? 'Welcome to your family tree!' : 'Open a tree'}</h2>
      {isWelcome && notice && <p className="modal-note">{notice.text}</p>}
      <div className="modal-choices">
        <button type="button" className="modal-choice" onClick={() => openTree(emptyTree(), 'start a new family tree', tip)}>
          Start a new family tree
        </button>
        <button type="button" className="modal-choice" onClick={() => fileInput.current?.click()}>
          Open a saved file
        </button>
        <button type="button" className="modal-choice" onClick={() => openTree(exampleTree(), OPEN_EXAMPLE, tip)}>
          Look at the example family
        </button>
      </div>
      <input ref={fileInput} type="file" accept=".json,application/json" hidden onChange={onPick} />
      {!isWelcome && (
        <>
          <p className="modal-note">This replaces the tree on screen. Save it first if you want to keep it.</p>
          <button type="button" className="button" onClick={() => setStartBox(null)}>
            Never mind
          </button>
        </>
      )}
    </Modal>
  );
}
