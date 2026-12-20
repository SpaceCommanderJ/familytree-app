import type { FamilyData, Person } from '../model/types';
import type { ColorBy } from '../model/viewSettings';
import { useTreeStore } from '../store/treeStore';
import { useViewStore } from '../store/viewStore';
import { colorsFor, letterColor, NEUTRAL, slices } from './personColors';

let latest: { family: FamilyData; colorBy: ColorBy; colors: ReturnType<typeof colorsFor> } | null = null;

/** Every bubble needs the same answer, so it is only worked out once per change. */
function cachedColors(family: FamilyData, colorBy: ColorBy) {
  if (latest?.family !== family || latest.colorBy !== colorBy) {
    latest = { family, colorBy, colors: colorsFor(family, colorBy) };
  }
  return latest.colors;
}

/** A round photo, or the person's first letter when there isn't one. */
export function Avatar({ person }: { person: Person }) {
  const colorBy = useViewStore((view) => view.colorBy);
  const family = useTreeStore((state) => state.tree.family);
  const colors = cachedColors(family, colorBy).get(person.id) ?? [NEUTRAL];

  if (person.photo) {
    const photo = { src: person.photo, alt: '', draggable: false };
    // A photo hides the color behind it, so colors that mean something go in a ring around it.
    if (colorBy === 'different') return <img className="avatar" {...photo} />;
    return (
      <div className="avatar ringed" style={{ background: slices(colors) }}>
        <img {...photo} />
      </div>
    );
  }
  return (
    <div className="avatar" style={{ background: slices(colors), color: letterColor(colors) }} aria-hidden="true">
      {[...person.name.trim()][0]?.toUpperCase()}
    </div>
  );
}
