import { keepEmptyGroupsNear, movePeople } from './edits';
import { circleAround, isInCircle, MIN_GROUP_SIZE, rectangleAround } from './layout';
import { drawnShape, isInShape } from './shapes';
import type { Box, Group, GroupShape, Id, Point, TreeFile } from './types';
import { isGroupVisible } from './visibility';

export const GROUP_COLORS = [
  { value: '#a8c5b5', name: 'Green' },
  { value: '#a9bfd9', name: 'Blue' },
  { value: '#e3bfa5', name: 'Orange' },
  { value: '#cdb6dc', name: 'Purple' },
  { value: '#e0cf8f', name: 'Yellow' },
  { value: '#e0adb5', name: 'Pink' },
];

export const GROUP_TEMPLATES = [
  { name: 'Our Family', color: '#a8c5b5' },
  { name: 'Extended Family', color: '#a9bfd9' },
  { name: 'Family of Choice', color: '#e3bfa5' },
];

/** The first color no group uses yet, so that new groups are easy to tell apart. */
export function nextColor(groups: Group[]): string {
  const used = new Set(groups.map((group) => group.color));
  return (GROUP_COLORS.find(({ value }) => !used.has(value)) ?? GROUP_COLORS[groups.length % GROUP_COLORS.length]!).value;
}

const positionsOf = (tree: TreeFile, ids: Id[] = []): Point[] => ids.flatMap((id) => tree.canvas.people[id] ?? []);

const withGroup = (tree: TreeFile, id: Id, edit: (group: Group) => Group): TreeFile => {
  const group = tree.family.groups.find((candidate) => candidate.id === id);
  const next = group && edit(group);
  if (!next || next === group) return tree;
  const groups = tree.family.groups.map((other) => (other === group ? next : other));
  return { ...tree, family: { ...tree.family, groups } };
};

export function addGroup(tree: TreeFile, group: Group, box: Box): TreeFile {
  return {
    ...tree,
    family: { ...tree.family, groups: [...tree.family.groups, group] },
    canvas: { ...tree.canvas, groups: { ...tree.canvas.groups, [group.id]: box } },
  };
}

/** A blank name is ignored, since names are required. */
export function updateGroup(tree: TreeFile, id: Id, changes: Partial<Pick<Group, 'name' | 'color'>>): TreeFile {
  return withGroup(tree, id, (group) => {
    const name = changes.name?.trim() ? changes.name : group.name;
    const color = changes.color ?? group.color;
    return name === group.name && color === group.color ? group : { ...group, name, color };
  });
}

/**
 * Changes a group's shape. A rectangle starts out fitted around the members,
 * and an oval does too when somebody would be left outside it.
 */
export function setShape(tree: TreeFile, id: Id, shape: GroupShape): TreeFile {
  const next = withGroup(tree, id, (group) => ((group.shape ?? 'oval') === shape ? group : { ...group, shape }));
  const box = tree.canvas.groups[id];
  if (next === tree || !box || shape === 'snug') return next;
  const members = positionsOf(tree, tree.family.groups.find((group) => group.id === id)?.memberIds);
  const fits = shape === 'oval' && members.every((position) => isInCircle(box, position));
  return fits ? next : fitGroup(next, id);
}

/** Removes the group only. The people in it stay in the tree. */
export function removeGroup(tree: TreeFile, id: Id): TreeFile {
  if (!tree.family.groups.some((group) => group.id === id)) return tree;
  const { [id]: _removed, ...boxes } = tree.canvas.groups;
  return {
    ...tree,
    family: { ...tree.family, groups: tree.family.groups.filter((group) => group.id !== id) },
    canvas: { ...tree.canvas, groups: boxes },
  };
}

export function setMembership(tree: TreeFile, groupId: Id, personId: Id, isMember: boolean): TreeFile {
  if (!tree.family.people.some((person) => person.id === personId)) return tree;
  const next = withGroup(tree, groupId, (group) => {
    if (group.memberIds.includes(personId) === isMember) return group;
    const memberIds = isMember
      ? [...group.memberIds, personId]
      : group.memberIds.filter((member) => member !== personId);
    return { ...group, memberIds };
  });
  return next === tree ? tree : keepEmptyGroupsNear(tree, next, personId);
}

/** Moves a group's shape, and everyone in the group along with it. */
export function moveGroup(tree: TreeFile, id: Id, to: Point): TreeFile {
  const box = tree.canvas.groups[id];
  const group = tree.family.groups.find((candidate) => candidate.id === id);
  if (!box || !group || (box.x === to.x && box.y === to.y)) return tree;

  const moves: Record<Id, Point> = {};
  for (const member of group.memberIds) {
    const from = tree.canvas.people[member];
    if (from) moves[member] = { x: from.x + to.x - box.x, y: from.y + to.y - box.y };
  }
  return resizeGroup(movePeople(tree, moves), id, { ...box, x: to.x, y: to.y });
}

/** Changes the oval or rectangle only. Nobody moves, joins or leaves. */
export function resizeGroup(tree: TreeFile, id: Id, box: Box): TreeFile {
  const old = tree.canvas.groups[id];
  if (!old) return tree;
  const next: Box = {
    x: box.x,
    y: box.y,
    width: Math.max(MIN_GROUP_SIZE, box.width),
    height: Math.max(MIN_GROUP_SIZE, box.height),
  };
  if (old.x === next.x && old.y === next.y && old.width === next.width && old.height === next.height) return tree;
  return { ...tree, canvas: { ...tree.canvas, groups: { ...tree.canvas.groups, [id]: next } } };
}

/** Moves and resizes the oval or rectangle so that it surrounds everyone in the group. A snug outline always does. */
export function fitGroup(tree: TreeFile, id: Id): TreeFile {
  const group = tree.family.groups.find((candidate) => candidate.id === id);
  const positions = positionsOf(tree, group?.memberIds);
  if (positions.length === 0 || group?.shape === 'snug') return tree;
  return resizeGroup(tree, id, group?.shape === 'rectangle' ? rectangleAround(positions) : circleAround(positions));
}

/**
 * The groups whose shape someone has just been dragged into without belonging to them.
 * Shapes they were already standing in don't count, so "no" isn't asked again after every little move.
 * Neither do hidden groups, and a snug outline only goes around the members who are visible.
 */
export function groupsEntered(
  tree: TreeFile,
  personId: Id,
  from: Point,
  to: Point,
  hidden: ReadonlySet<Id> = new Set(),
): Id[] {
  return tree.family.groups
    .filter((group) => {
      const box = tree.canvas.groups[group.id];
      if (!box || group.memberIds.includes(personId) || !isGroupVisible(group, hidden)) return false;
      const visible = group.memberIds.filter((id) => !hidden.has(id));
      const shape = drawnShape(group, box, positionsOf(tree, visible));
      return isInShape(shape, to) && !isInShape(shape, from);
    })
    .map((group) => group.id);
}
