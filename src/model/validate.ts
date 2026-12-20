import { GROUP_SHAPES, SCHEMA_VERSION, type TreeFile } from './types';

/** Thrown when a file isn't a usable family tree. The message is safe to show to the user. */
export class TreeFileError extends Error {}

type Obj = Record<string, unknown>;

function check(condition: boolean, message: string): asserts condition {
  if (!condition) throw new TreeFileError(message);
}

function asObject(value: unknown, what: string): Obj {
  check(typeof value === 'object' && value !== null && !Array.isArray(value), `${what} is missing or damaged.`);
  return value as Obj;
}

function asArray(value: unknown, what: string): unknown[] {
  check(Array.isArray(value), `${what} is missing or damaged.`);
  return value;
}

const isText = (value: unknown): value is string => typeof value === 'string' && value.trim() !== '';
const isNumber = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);

const OPTIONAL_TEXT = ['photo', 'relationshipLabel', 'birthday', 'livesIn', 'funFacts'];

/**
 * Checks data from a file or localStorage and returns it as a TreeFile.
 * When the format changes, upgrade older versions here before the checks run.
 */
export function parseTreeFile(data: unknown): TreeFile {
  const root = asObject(data, 'The family tree');
  check(isNumber(root.schemaVersion), "This doesn't look like a family tree file.");
  check(root.schemaVersion <= SCHEMA_VERSION, 'This file was made by a newer version of the app.');
  check(root.schemaVersion === SCHEMA_VERSION, "This file's version isn't supported.");

  const family = asObject(root.family, 'The family data');
  const canvas = asObject(root.canvas, 'The canvas layout');
  const personSpots = asObject(canvas.people, 'The layout of people');
  const groupSpots = asObject(canvas.groups, 'The layout of groups');

  const usedIds = new Set<string>();
  const claimId = (item: Obj, what: string): string => {
    check(isText(item.id), `${what} has no id.`);
    check(!usedIds.has(item.id), `Two items share the id "${item.id}".`);
    usedIds.add(item.id);
    return item.id;
  };

  const personIds = new Set<string>();
  for (const value of asArray(family.people, 'The list of people')) {
    const person = asObject(value, 'A person');
    const id = claimId(person, 'A person');
    check(isText(person.name), 'A person has no name.');
    check(
      person.gender === undefined || person.gender === 'female' || person.gender === 'male',
      `${person.name} has an unknown gender value.`,
    );
    for (const key of OPTIONAL_TEXT) {
      check(person[key] === undefined || typeof person[key] === 'string', `${person.name} has a damaged "${key}".`);
    }
    // Photos must live inside the file, so opening a tree never loads anything from the internet.
    check(
      person.photo === undefined || (person.photo as string).startsWith('data:image/'),
      `${person.name}'s photo is damaged.`,
    );
    const spot = asObject(personSpots[id], `${person.name}'s place on the canvas`);
    check(isNumber(spot.x) && isNumber(spot.y), `${person.name}'s place on the canvas is damaged.`);
    personIds.add(id);
  }

  const isPerson = (id: unknown): boolean => typeof id === 'string' && personIds.has(id);

  for (const value of asArray(family.relationships, 'The list of relationships')) {
    const rel = asObject(value, 'A relationship');
    claimId(rel, 'A relationship');
    let ends: [unknown, unknown];
    if (rel.type === 'parent') {
      ends = [rel.parentId, rel.childId];
    } else if (rel.type === 'partner') {
      check(rel.status === 'current' || rel.status === 'separated', 'A partner line has an unknown status.');
      ends = [rel.a, rel.b];
    } else {
      check(rel.type === 'sibling', 'A relationship has an unknown type.');
      check(rel.kind === 'full' || rel.kind === 'half' || rel.kind === 'step', 'A sibling line has an unknown kind.');
      ends = [rel.a, rel.b];
    }
    check(ends.every(isPerson), "A relationship points to someone who isn't in the tree.");
    check(ends[0] !== ends[1], 'A relationship connects someone to themselves.');
  }

  for (const value of asArray(family.groups, 'The list of groups')) {
    const group = asObject(value, 'A group');
    const id = claimId(group, 'A group');
    check(isText(group.name), 'A group has no name.');
    check(typeof group.color === 'string' && /^#[0-9a-f]{6}$/i.test(group.color), `${group.name} has a damaged color.`);
    check(
      group.shape === undefined || GROUP_SHAPES.some((shape) => shape === group.shape),
      ` has an unknown shape.`,
    );
    const members = asArray(group.memberIds, `${group.name}'s list of people`);
    check(members.every(isPerson), `${group.name} includes someone who isn't in the tree.`);
    check(new Set(members).size === members.length, `${group.name} lists someone twice.`);
    const box = asObject(groupSpots[id], `${group.name}'s place on the canvas`);
    check(
      isNumber(box.x) && isNumber(box.y) && isNumber(box.width) && isNumber(box.height) && box.width > 0 && box.height > 0,
      `${group.name}'s place on the canvas is damaged.`,
    );
  }

  check(root.whoAmI === undefined || isPerson(root.whoAmI), "\"Who am I?\" points to someone who isn't in the tree.");

  return data as TreeFile;
}
