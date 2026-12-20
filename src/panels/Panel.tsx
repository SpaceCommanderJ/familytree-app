import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useTreeStore } from '../store/treeStore';

/** The side panel, with its title and close button. */
export function Panel({ title, children }: { title: string; children: ReactNode }) {
  const { select } = useTreeStore.getState();
  return (
    <aside className="panel" aria-label={title}>
      <div className="panel-header">
        <h2>{title}</h2>
        <button type="button" className="button close" aria-label="Close" onClick={() => select(null)}>
          ✕
        </button>
      </div>
      {children}
    </aside>
  );
}

/** A name box that never saves a blank name. */
export function NameField({ name, onChange }: { name: string; onChange: (name: string) => void }) {
  const input = useRef<HTMLInputElement>(null);
  // Holds the text only while the box is blank.
  const [blank, setBlank] = useState<string | null>(null);

  useEffect(() => {
    if (useTreeStore.getState().isNew) input.current?.select();
  }, []);

  return (
    <label className="field">
      Name
      <input
        ref={input}
        type="text"
        value={blank ?? name}
        maxLength={60}
        onChange={(event) => {
          const text = event.target.value;
          setBlank(text.trim() ? null : text);
          if (text.trim()) onChange(text);
        }}
        onBlur={() => setBlank(null)}
      />
      {blank !== null && <span className="hint">A name is needed here.</span>}
    </label>
  );
}

/** A button for being in or out of a group. */
export function MemberToggle({ isOn, onToggle, children }: { isOn: boolean; onToggle: () => void; children: ReactNode }) {
  return (
    <button type="button" className="member-toggle" aria-pressed={isOn} onClick={onToggle}>
      <span className="member-tick" aria-hidden="true">
        {isOn ? '✓' : ''}
      </span>
      {children}
    </button>
  );
}

/** A remove button that asks first. */
export function RemoveButton({ label, question, onRemove }: { label: string; question: string; onRemove: () => void }) {
  const [isAsking, setIsAsking] = useState(false);
  if (!isAsking) {
    return (
      <button type="button" className="button quiet" onClick={() => setIsAsking(true)}>
        {label}
      </button>
    );
  }
  return (
    <div className="confirm" role="alert">
      <p>{question}</p>
      <div className="row">
        <button type="button" className="button" autoFocus onClick={() => setIsAsking(false)}>
          No, keep
        </button>
        <button type="button" className="button danger" onClick={onRemove}>
          Yes, remove
        </button>
      </div>
    </div>
  );
}
