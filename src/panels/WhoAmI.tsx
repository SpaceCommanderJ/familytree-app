import { useState } from 'react';
import { Avatar } from '../canvas/Avatar';
import { useTreeStore } from '../store/treeStore';
import { Modal } from './Modal';

/** The toolbar button, and the box where you choose which person you are. */
export function WhoAmI() {
  const people = useTreeStore((state) => state.tree.family.people);
  const whoAmI = useTreeStore((state) => state.tree.whoAmI);
  const { setWhoAmI } = useTreeStore.getState();
  const [isOpen, setIsOpen] = useState(false);

  const me = people.find((person) => person.id === whoAmI);
  const choose = (id: string | undefined) => {
    setWhoAmI(id);
    setIsOpen(false);
  };

  return (
    <>
      <button type="button" className={me ? 'button who on' : 'button who'} onClick={() => setIsOpen(true)}>
        {me ? `I am ${me.name}` : 'Who am I?'}
      </button>
      {isOpen && (
        <Modal titleId="who-title" onClose={() => setIsOpen(false)}>
          <h2 id="who-title">Who am I?</h2>
          {people.length === 0 && <p className="modal-note">Add some people first.</p>}
          <div className="who-choices">
            {people.map((person) => (
              <button
                key={person.id}
                type="button"
                className="who-choice"
                aria-pressed={person.id === whoAmI}
                onClick={() => choose(person.id)}
              >
                <Avatar person={person} />
                {person.name}
              </button>
            ))}
          </div>
          <div className="row">
            <button type="button" className="button" onClick={() => setIsOpen(false)}>
              Never mind
            </button>
            {me && (
              <button type="button" className="button" onClick={() => choose(undefined)}>
                Hide the labels
              </button>
            )}
          </div>
        </Modal>
      )}
    </>
  );
}
