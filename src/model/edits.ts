import { AVATAR_CENTER, defaultGroupBox } from './layout';
import type { Id, Person, Point, Relationship, TreeFile } from './types';

/*
 * Every change to the tree is a pure function: old tree in, new tree out.
 * Undo/redo can then simply keep the older trees.
 */

export type PersonChanges = Partial<Omit<Person, 'id'>>;

export function addPerson(tree: TreeFile, person: Person, position: Point): TreeFile {
  return {
    ...tree,
    family: { ...tree.family, people: [...tree.family.people, person] },
    canvas: { ...tree.canvas, people: { ...tree.canvas.people, [person.id]: position } },
  };
}

/** Optional details that are blank or undefined are removed. A blank name is ignored, since names are required. */
export function updatePerson(tree: TreeFile, id: Id, changes: PersonChanges): TreeFile {
  const current = tree.family.people.find((person) => person.id === id);
  if (!current) return tree;

  const next: Person = { ...current, ...changes };
  if (!next.name?.trim()) next.name = current.name;
  for (const key of ['gender', 'photo', 'relationshipLabel', 'birthday', 'livesIn', 'funFacts'] as const) {
    if (!next[key]?.trim()) delete next[key];
  }

  const keys = new Set([...Object.keys(current), ...Object.keys(next)]) as Set<keyof Person>;
  if ([...keys].every((key) => current[key] === next[key])) return tree;

  const people = tree.family.people.map((person) => (person.id === id ? next : person));
  return { ...tree, family: { ...tree.family, people } };
}

const involves = (rel: Relationship, id: Id): boolean =>
  rel.type === 'parent' ? rel.parentId === id || rel.childId === id : rel.a === id || rel.b === id;

/** A snug outline has nothing to follow once its last member leaves, so it waits where they were. */
export function keepEmptyGroupsNear(before: TreeFile, after: TreeFile, personId: Id): TreeFile {
  const spot = before.canvas.people[personId];
  const emptied = before.family.groups.filter(
    ({ id, shape, memberIds }) =>
      shape === 'snug' && memberIds.length > 0 && after.family.groups.find((group) => group.id === id)?.memberIds.length === 0,
  );
  if (!spot || emptied.length === 0) return after;
  const box = defaultGroupBox({ x: spot.x + AVATAR_CENTER.x, y: spot.y + AVATAR_CENTER.y });
  const boxes = Object.fromEntries(emptied.map(({ id }) => [id, box]));
  return { ...after, canvas: { ...after.canvas, groups: { ...after.canvas.groups, ...boxes } } };
}

/** Also removes the person's relationships and group memberships. */
export function removePerson(tree: TreeFile, id: Id): TreeFile {
  if (!tree.family.people.some((person) => person.id === id)) return tree;

  const { [id]: _removed, ...positions } = tree.canvas.people;
  const next: TreeFile = {
    ...tree,
    family: {
      people: tree.family.people.filter((person) => person.id !== id),
      relationships: tree.family.relationships.filter((rel) => !involves(rel, id)),
      groups: tree.family.groups.map((group) =>
        group.memberIds.includes(id)
          ? { ...group, memberIds: group.memberIds.filter((member) => member !== id) }
          : group,
      ),
    },
    canvas: { ...tree.canvas, people: positions },
  };
  if (next.whoAmI === id) delete next.whoAmI;
  return keepEmptyGroupsNear(tree, next, id);
}

export function movePeople(tree: TreeFile, moves: Record<Id, Point>): TreeFile {
  const changed = Object.entries(moves).filter(([id, to]) => {
    const from = tree.canvas.people[id];
    return from && (from.x !== to.x || from.y !== to.y);
  });
  if (changed.length === 0) return tree;
  return {
    ...tree,
    canvas: { ...tree.canvas, people: { ...tree.canvas.people, ...Object.fromEntries(changed) } },
  };
}

/** Chooses whose point of view the relationship labels take, or nobody's. */
export function setWhoAmI(tree: TreeFile, id: Id | undefined): TreeFile {
  if (id === tree.whoAmI) return tree;
  if (id !== undefined && !tree.family.people.some((person) => person.id === id)) return tree;
  const { whoAmI: _previous, ...rest } = tree;
  return id === undefined ? rest : { ...rest, whoAmI: id };
}

/** The closest spot to `wanted` where a new bubble won't cover an existing one. */
export function findFreeSpot(wanted: Point, taken: Point[], spacing = 210): Point {
  const isFree = (spot: Point) =>
    taken.every((other) => Math.abs(other.x - spot.x) >= spacing || Math.abs(other.y - spot.y) >= spacing);

  // Look in growing rings. Each ring has more spots than the one before, so this always finds one.
  for (let ring = 0; ; ring++) {
    const steps = Math.max(1, ring * 8);
    for (let i = 0; i < steps; i++) {
      const angle = (i / steps) * 2 * Math.PI;
      const distance = (ring * spacing) / 2;
      const spot = {
        x: Math.round(wanted.x + Math.cos(angle) * distance),
        y: Math.round(wanted.y + Math.sin(angle) * distance),
      };
      if (isFree(spot)) return spot;
    }
  }
}
