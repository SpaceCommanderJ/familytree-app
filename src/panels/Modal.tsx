import { useEffect, useRef, type ReactNode } from 'react';

/** A box in front of everything else. Escape or a click outside closes it. */
export function Modal({ titleId, onClose, children }: { titleId: string; onClose: () => void; children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null);
  /** Where the mouse went down. Dragging something in the box and letting go outside it isn't a click outside. */
  const pressed = useRef<EventTarget | null>(null);

  useEffect(() => {
    if (!dialog.current?.open) dialog.current?.showModal();
  }, []);

  return (
    <dialog
      ref={dialog}
      className="modal"
      aria-labelledby={titleId}
      onClose={onClose}
      onPointerDown={(event) => {
        pressed.current = event.target;
      }}
      onClick={(event) => {
        // Only the area around the box counts as the dialog itself; the box has its own element.
        if (event.target === event.currentTarget && pressed.current === event.currentTarget) onClose();
      }}
    >
      <div className="modal-box">{children}</div>
    </dialog>
  );
}
