import { useReactFlow } from '@xyflow/react';
import { useEffect, useState } from 'react';
import { CANVAS_ID } from '../canvas/FamilyCanvas';
import { downloadTree } from '../lib/fileIO';
import { PERSON_HEIGHT, PERSON_WIDTH } from '../model/layout';
import type { StepStatus } from '../store/history';
import { canRedo, canUndo, useTreeStore } from '../store/treeStore';
import { AddGroupBox } from './GroupBoxes';
import { ViewMenu } from './ViewMenu';
import { WhoAmI } from './WhoAmI';

function save() {
  const { tree, setNotice } = useTreeStore.getState();
  setNotice({ text: `Saved ${downloadTree(tree)} to your Downloads folder.`, isProblem: false });
}

/** Looks gray when a step belongs to another view, but can still be pressed to find out why. */
function StepButton({ label, status, onClick }: { label: string; status: StepStatus; onClick: () => void }) {
  return (
    <button
      type="button"
      className="button"
      disabled={status === 'none'}
      aria-disabled={status === 'blocked' || undefined}
      onClick={onClick}
    >
      {label}
    </button>
  );
}

export function Toolbar() {
  const undoable = useTreeStore(canUndo);
  const redoable = useTreeStore(canRedo);
  const { addPerson, addGroup, undo, redo, setStartBox } = useTreeStore.getState();
  const { screenToFlowPosition } = useReactFlow();
  const [isAddingGroup, setIsAddingGroup] = useState(false);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || event.altKey) return;
      const key = event.key.toLowerCase();
      const action =
        key === 's' ? save : key === 'y' || (key === 'z' && event.shiftKey) ? redo : key === 'z' ? undo : null;
      if (!action) return;
      event.preventDefault();
      // Leave the tree alone while a box is open in front of it.
      if (!event.repeat && !document.querySelector('dialog[open]')) action();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [undo, redo]);

  const middleOfView = () => {
    const area = document.getElementById(CANVAS_ID)!.getBoundingClientRect();
    return screenToFlowPosition({ x: area.left + area.width / 2, y: area.top + area.height / 2 });
  };

  const addInMiddle = () => {
    const middle = middleOfView();
    addPerson({ x: middle.x - PERSON_WIDTH / 2, y: middle.y - PERSON_HEIGHT / 2 });
  };

  return (
    <header className="toolbar">
      <button type="button" className="button primary" onClick={addInMiddle}>
        Add Person
      </button>
      <button type="button" className="button" onClick={() => setIsAddingGroup(true)}>
        Add Group
      </button>
      <WhoAmI />
      <ViewMenu />
      <span className="toolbar-gap" />
      <button type="button" className="button" onClick={save}>
        Save
      </button>
      <button type="button" className="button" onClick={() => setStartBox('open')}>
        Open
      </button>
      <span className="toolbar-gap" />
      <StepButton label="Undo" status={undoable} onClick={undo} />
      <StepButton label="Redo" status={redoable} onClick={redo} />
      {isAddingGroup && (
        <AddGroupBox
          onClose={() => setIsAddingGroup(false)}
          onPick={(name, color) => {
            setIsAddingGroup(false);
            addGroup(name, color, middleOfView());
          }}
        />
      )}
    </header>
  );
}
