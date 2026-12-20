import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { Avatar } from '../canvas/Avatar';
import { groupColor } from '../canvas/GroupNode';
import { cropPhoto, openPicture } from '../lib/resizePhoto';
import type { Crop } from '../model/crop';
import type { Person } from '../model/types';
import { showAlso as withMore } from '../model/visibility';
import { useTreeStore } from '../store/treeStore';
import { MemberToggle, NameField, Panel, RemoveButton } from './Panel';
import { PhotoBox } from './PhotoBox';

const GENDERS: { value: Person['gender']; label: string }[] = [
  { value: 'female', label: 'Female' },
  { value: 'male', label: 'Male' },
  { value: undefined, label: 'Not set' },
];

export function PersonPanel() {
  const person = useTreeStore((state) => state.tree.family.people.find((p) => p.id === state.selectedId));
  // The key gives each person a fresh form.
  return person ? <PersonForm key={person.id} person={person} /> : null;
}

function PersonForm({ person }: { person: Person }) {
  const groups = useTreeStore((state) => state.tree.family.groups);
  const { updatePerson, removePerson, setMembership } = useTreeStore.getState();

  return (
    <Panel title={`About ${person.name}`}>
      <PhotoField person={person} />
      <NameField name={person.name} onChange={(name) => updatePerson(person.id, { name })} />

      <label className="field">
        What do you call them?
        <input
          type="text"
          value={person.relationshipLabel ?? ''}
          placeholder="Grandpa, Dadaji..."
          maxLength={40}
          onChange={(event) => updatePerson(person.id, { relationshipLabel: event.target.value })}
        />
      </label>

      <ShowButtons person={person} />

      <fieldset className="field">
        <legend>Gender</legend>
        <div className="choices">
          {GENDERS.map(({ value, label }) => (
            <label key={label} className="choice">
              <input
                type="radio"
                name="gender"
                checked={person.gender === value}
                onChange={() => updatePerson(person.id, { gender: value })}
              />
              {label}
            </label>
          ))}
        </div>
      </fieldset>

      <BirthdayField person={person} />

      <label className="field">
        Where do they live?
        <input
          type="text"
          value={person.livesIn ?? ''}
          onChange={(event) => updatePerson(person.id, { livesIn: event.target.value })}
        />
      </label>

      <label className="field">
        Fun facts
        <textarea
          rows={4}
          value={person.funFacts ?? ''}
          onChange={(event) => updatePerson(person.id, { funFacts: event.target.value })}
        />
      </label>

      {groups.length > 0 && (
        <fieldset className="field">
          <legend>Groups</legend>
          {groups.map((group) => {
            const isOn = group.memberIds.includes(person.id);
            return (
              <MemberToggle key={group.id} isOn={isOn} onToggle={() => setMembership(group.id, person.id, !isOn)}>
                <span className="group-dot" style={groupColor(group.color)} />
                {group.name}
              </MemberToggle>
            );
          })}
        </fieldset>
      )}

      <RemoveButton
        label="Remove person"
        question={`Remove ${person.name} and all their connections?`}
        onRemove={() => removePerson(person.id)}
      />
    </Panel>
  );
}

/** Walks through the tree one person at a time. */
function ShowButtons({ person }: { person: Person }) {
  const family = useTreeStore((state) => state.tree.family);
  const visibility = useTreeStore((state) => state.visibility);
  const { showOnly, showAlso, hidePerson } = useTreeStore.getState();
  return (
    <fieldset className="field">
      <legend>Who to show</legend>
      <button type="button" className="button" onClick={() => showOnly(person.id)}>
        Show only their direct relatives
      </button>
      <button
        type="button"
        className="button"
        disabled={withMore(visibility, family, person.id) === visibility} // they are all visible already
        onClick={() => showAlso(person.id)}
      >
        Also show their direct relatives
      </button>
      <button type="button" className="button" onClick={() => hidePerson(person.id)}>
        Hide this person
      </button>
    </fieldset>
  );
}

/**
 * The browser reports a half-typed date as blank, so the box keeps its own text
 * and only complete dates are saved. Clearing the box saves when you leave it.
 */
function BirthdayField({ person }: { person: Person }) {
  const { updatePerson } = useTreeStore.getState();
  const input = useRef<HTMLInputElement>(null);
  const saved = person.birthday ?? '';

  useEffect(() => {
    const box = input.current;
    if (box && box.value !== saved) box.value = saved;
  }, [saved]);

  return (
    <label className="field">
      Birthday
      <input
        ref={input}
        type="date"
        defaultValue={saved}
        min="1000-01-01"
        max="9999-12-31"
        onChange={(event) => {
          const { value, validity } = event.target;
          if (value && validity.valid) updatePerson(person.id, { birthday: value });
        }}
        onBlur={(event) => {
          const { value, validity } = event.target;
          if (!value && validity.valid) updatePerson(person.id, { birthday: undefined });
          else if (!validity.valid) event.target.value = saved;
        }}
      />
    </label>
  );
}

function PhotoField({ person }: { person: Person }) {
  const { updatePerson } = useTreeStore.getState();
  const fileInput = useRef<HTMLInputElement>(null);
  const pickButton = useRef<HTMLButtonElement>(null);
  const [problem, setProblem] = useState(false);
  /** The picture that was just picked, while choosing which part to keep. */
  const [picked, setPicked] = useState<{ picture: ImageBitmap; url: string } | null>(null);

  // Full-size pictures take a lot of memory, so let go of each one as soon as it is done with.
  useEffect(() => {
    if (!picked) return;
    return () => {
      picked.picture.close();
      URL.revokeObjectURL(picked.url);
      pickButton.current?.focus(); // the box is gone by now
    };
  }, [picked]);

  const onPick = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = ''; // lets the same file be picked again
    if (!file) return;
    setProblem(false);
    try {
      const picture = await openPicture(file);
      setPicked({ picture, url: URL.createObjectURL(file) });
    } catch {
      setProblem(true);
    }
  };


  const onUse = (crop: Crop) => {
    if (!picked) return;
    try {
      updatePerson(person.id, { photo: cropPhoto(picked.picture, crop) });
    } catch {
      setProblem(true);
    }
    setPicked(null);
  };

  return (
    <div className="photo-field">
      <Avatar person={person} />
      <div className="photo-buttons">
        <button ref={pickButton} type="button" className="button" onClick={() => fileInput.current?.click()}>
          {person.photo ? 'Change photo' : 'Add photo'}
        </button>
        {person.photo && (
          <button type="button" className="button quiet" onClick={() => updatePerson(person.id, { photo: undefined })}>
            Remove photo
          </button>
        )}
        <input ref={fileInput} type="file" accept="image/*" hidden onChange={onPick} />
      </div>
      {problem && (
        <p className="hint" role="alert">
          That file couldn't be opened as a picture. Try a JPG or PNG.
        </p>
      )}
      {picked && (
        // The key starts again in the middle for each picture.
        <PhotoBox key={picked.url} name={person.name} {...picked} onUse={onUse} onClose={() => setPicked(null)} />
      )}
    </div>
  );
}
