import { useEffect, useRef, useState } from 'react';
import type { ColorBy, LineStyle } from '../model/viewSettings';
import { LINE_TYPES, type LineType } from '../model/visibility';
import { useTreeStore } from '../store/treeStore';
import { changeView, useViewStore } from '../store/viewStore';
import { MemberToggle } from './Panel';

const COLOR_LABELS: { value: ColorBy; label: string }[] = [
  { value: 'different', label: 'Different for everyone' },
  { value: 'gender', label: 'Gender' },
  { value: 'group', label: 'Group' },
  { value: 'generation', label: 'Generation' },
];

const STYLE_LABELS: { value: LineStyle; label: string }[] = [
  { value: 'tree', label: 'Family tree' },
  { value: 'arrows', label: 'Arrows' },
];

const LINE_LABELS: Record<LineType, string> = {
  parent: 'Parent lines',
  partner: 'Partner lines',
  sibling: 'Sibling lines',
};

/** The toolbar button for choosing what is drawn. It isn't a Modal, so the tree stays in view while you try things. */
export function ViewMenu() {
  const [isOpen, setIsOpen] = useState(false);
  const container = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!container.current?.contains(event.target as Node)) setIsOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      setIsOpen(false);
      button.current?.focus();
    };
    // Listens on the way down, because the canvas keeps some of these events to itself.
    window.addEventListener('pointerdown', onPointerDown, true);
    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown, true);
      window.removeEventListener('keydown', onKeyDown, true);
    };
  }, [isOpen]);

  return (
    <div className="view-menu" ref={container}>
      <button
        ref={button}
        type="button"
        className="button"
        aria-expanded={isOpen}
        onClick={() => setIsOpen(!isOpen)}
      >
        View
      </button>
      {isOpen && (
        <div className="view-box" role="group" aria-label="View">
          <LabelSwitches />
          <ColorChoice />
          <LineStyleChoice />
          <LiningUp />
          <LineSwitches />
          <HiddenPeople />
        </div>
      )}
    </div>
  );
}

function LineStyleChoice() {
  const lineStyle = useViewStore((view) => view.lineStyle);
  return (
    <fieldset className="field">
      <legend>Line style</legend>
      <div className="choices">
        {STYLE_LABELS.map(({ value, label }) => (
          <label key={value} className="choice">
            <input
              type="radio"
              name="line-style"
              checked={lineStyle === value}
              onChange={() => changeView({ lineStyle: value })}
            />
            {label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function LineSwitches() {
  const hiddenLines = useTreeStore((state) => state.hiddenLines);
  const { toggleLines } = useTreeStore.getState();
  return (
    <fieldset className="field">
      <legend>Show these lines</legend>
      <div className="toggles">
        {LINE_TYPES.map((type) => (
          <MemberToggle key={type} isOn={!hiddenLines.includes(type)} onToggle={() => toggleLines(type)}>
            {LINE_LABELS[type]}
          </MemberToggle>
        ))}
      </div>
    </fieldset>
  );
}

function LiningUp() {
  const snap = useViewStore((view) => view.snap);
  const { lineUpEveryone } = useTreeStore.getState();
  return (
    <fieldset className="field">
      <legend>Lining people up</legend>
      <div className="toggles">
        <MemberToggle isOn={snap} onToggle={() => changeView({ snap: !snap })}>
          Snap into line
        </MemberToggle>
        <button type="button" className="button" onClick={lineUpEveryone}>
          Line everyone up
        </button>
      </div>
      <span className="field-note">Hold Alt while dragging to move someone freely.</span>
    </fieldset>
  );
}

function HiddenPeople() {
  const people = useTreeStore((state) => state.tree.family.people);
  const hidden = useTreeStore((state) => state.visibility.hidden);
  const { bringBack } = useTreeStore.getState();
  if (hidden.length === 0) return null;
  return (
    <fieldset className="field">
      <legend>Hidden people</legend>
      <div className="hidden-people">
        {people
          .filter((person) => hidden.includes(person.id))
          .map((person) => (
            <button key={person.id} type="button" className="button" onClick={() => bringBack(person.id)}>
              Show {person.name}
            </button>
          ))}
      </div>
    </fieldset>
  );
}

function ColorChoice() {
  const colorBy = useViewStore((view) => view.colorBy);
  return (
    <fieldset className="field">
      <legend>Color by</legend>
      <div className="choices wrapped">
        {COLOR_LABELS.map(({ value, label }) => (
          <label key={value} className="choice">
            <input type="radio" name="color-by" checked={colorBy === value} onChange={() => changeView({ colorBy: value })} />
            {label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function LabelSwitches() {
  const showNames = useViewStore((view) => view.showNames);
  const showCallNames = useViewStore((view) => view.showCallNames);
  return (
    <fieldset className="field">
      <legend>Show under each photo</legend>
      <div className="toggles">
        <MemberToggle isOn={showNames} onToggle={() => changeView({ showNames: !showNames })}>
          Names
        </MemberToggle>
        <MemberToggle isOn={showCallNames} onToggle={() => changeView({ showCallNames: !showCallNames })}>
          What you call them
        </MemberToggle>
      </div>
    </fieldset>
  );
}
