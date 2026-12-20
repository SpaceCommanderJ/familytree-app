import type { PersonChanges } from './edits';
import { endsOf, findBetween, type NewRelationship } from './relationships';
import type { Group, Id, Point, TreeFile } from './types';

/*
 * What each change is called in messages such as "Undid: move Ben".
 * These take the tree from just before the change, since that still has the names of people who are being removed.
 */

const person = (tree: TreeFile, id: Id) => tree.family.people.find((other) => other.id === id);
const nameOf = (tree: TreeFile, id: Id) => person(tree, id)?.name ?? 'someone';
const groupNameOf = (tree: TreeFile, id: Id) => tree.family.groups.find((group) => group.id === id)?.name ?? 'a group';
const countPeople = (count: number) => (count === 1 ? '1 person' : `${count} people`);

/** The photo isn't here because adding, changing and removing one are all called something else. */
const DETAILS: Record<Exclude<keyof PersonChanges, 'photo'>, (name: string) => string> = {
  name: (name) => `change ${name}'s name`,
  gender: (name) => `change ${name}'s gender`,
  relationshipLabel: (name) => `change what you call ${name}`,
  birthday: (name) => `change ${name}'s birthday`,
  livesIn: (name) => `change where ${name} lives`,
  funFacts: (name) => `change ${name}'s fun facts`,
};

export function updatingPerson(tree: TreeFile, id: Id, changes: PersonChanges): string {
  const name = nameOf(tree, id);
  const [field, ...others] = Object.keys(changes) as (keyof PersonChanges)[];
  if (field === undefined || others.length > 0) return `change ${name}'s details`;
  if (field !== 'photo') return DETAILS[field](name);
  if (!changes.photo) return `remove ${name}'s photo`;
  return person(tree, id)?.photo ? `change ${name}'s photo` : `add ${name}'s photo`;
}

export const removingPerson = (tree: TreeFile, id: Id): string => `remove ${nameOf(tree, id)}`;

/** Names one person, or counts several. Anyone who ends up where they started isn't counted. */
export function movingPeople(tree: TreeFile, moves: Record<Id, Point>): string {
  const moved = Object.entries(moves).filter(([id, to]) => {
    const from = tree.canvas.people[id];
    return from && (from.x !== to.x || from.y !== to.y);
  });
  return moved.length === 1 ? `move ${nameOf(tree, moved[0]![0])}` : `move ${countPeople(moved.length)}`;
}

export const settingWhoAmI = (tree: TreeFile, id: Id | undefined): string =>
  id === undefined ? 'hide the "Who am I?" labels' : `set "Who am I?" to ${nameOf(tree, id)}`;

export const addingGroup = (name: string): string => `add the group ${name}`;
export const removingGroup = (tree: TreeFile, id: Id): string => `remove the group ${groupNameOf(tree, id)}`;

export function updatingGroup(tree: TreeFile, id: Id, changes: Partial<Pick<Group, 'name' | 'color' | 'shape'>>): string {
  const [field, ...others] = Object.keys(changes);
  return `change the ${others.length > 0 ? 'details' : field} of ${groupNameOf(tree, id)}`;
}

/** Everyone in a group moves along with it. */
export function movingGroup(tree: TreeFile, id: Id): string {
  const count = tree.family.groups.find((group) => group.id === id)?.memberIds.length ?? 0;
  return `move ${groupNameOf(tree, id)}${count > 0 ? ` and the ${countPeople(count)} in it` : ''}`;
}

export const resizingGroup = (tree: TreeFile, id: Id): string => `resize ${groupNameOf(tree, id)}`;
export const fittingGroup = (tree: TreeFile, id: Id): string => `fit ${groupNameOf(tree, id)} around its people`;

export function settingMembership(tree: TreeFile, groupId: Id, personId: Id, isMember: boolean): string {
  const name = nameOf(tree, personId);
  const group = groupNameOf(tree, groupId);
  return isMember ? `add ${name} to ${group}` : `take ${name} out of ${group}`;
}

export function connecting(tree: TreeFile, rel: NewRelationship): string {
  const [a, b] = endsOf(rel);
  const names = `${nameOf(tree, a)} and ${nameOf(tree, b)}`;
  return findBetween(tree.family.relationships, a, b) ? `change how ${names} are related` : `connect ${names}`;
}

export function disconnecting(tree: TreeFile, id: Id): string {
  const rel = tree.family.relationships.find((other) => other.id === id);
  if (!rel) return 'remove a line';
  const [a, b] = endsOf(rel);
  return `remove the line between ${nameOf(tree, a)} and ${nameOf(tree, b)}`;
}
