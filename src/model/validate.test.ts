import { describe, expect, it } from 'vitest';
import sample from '../data/sampleFamily.json';
import { parseTreeFile, TreeFileError } from './validate';

/** A fresh, loosely typed copy of the sample that a test can damage. */
const copy = (): any => structuredClone(sample);

describe('parseTreeFile', () => {
  it('accepts the sample family', () => {
    expect(parseTreeFile(copy())).toEqual(sample);
  });

  it.each(['oval', 'rectangle', 'snug'])('accepts a group shape: %s', (shape) => {
    const tree = copy();
    tree.family.groups[0].shape = shape;
    expect(parseTreeFile(tree).family.groups[0]!.shape).toBe(shape);
  });

  it('accepts an empty tree', () => {
    const empty = {
      schemaVersion: 1,
      family: { people: [], relationships: [], groups: [] },
      canvas: { people: {}, groups: {} },
    };
    expect(parseTreeFile(empty)).toEqual(empty);
  });

  it.each([null, [], 'hello', {}])('rejects something that is not a tree: %j', (data) => {
    expect(() => parseTreeFile(data)).toThrow(TreeFileError);
  });

  const damage: [string, (tree: any) => void, RegExp][] = [
    ['a newer version', (t) => (t.schemaVersion = 2), /newer version/],
    ['a missing name', (t) => (t.family.people[0].name = ' '), /no name/],
    ['a repeated id', (t) => (t.family.people[1].id = t.family.people[0].id), /share the id/],
    ['a photo from the internet', (t) => (t.family.people[0].photo = 'https://example.com/a.jpg'), /photo/],
    ['a missing position', (t) => delete t.canvas.people.maya, /place on the canvas/],
    ['a relationship to nobody', (t) => (t.family.relationships[0].childId = 'nobody'), /isn't in the tree/],
    ['a relationship to oneself', (t) => (t.family.relationships[0].childId = t.family.relationships[0].parentId), /themselves/],
    ['an unknown relationship type', (t) => (t.family.relationships[0].type = 'friend'), /unknown type/],
    ['a group member who is missing', (t) => t.family.groups[0].memberIds.push('nobody'), /isn't in the tree/],
    ['an unknown group shape', (t) => (t.family.groups[0].shape = 'star'), /unknown shape/],
    ['an unknown "Who am I?"', (t) => (t.whoAmI = 'nobody'), /Who am I/],
  ];

  it.each(damage)('rejects %s', (_name, breakIt, message) => {
    const tree = copy();
    breakIt(tree);
    expect(() => parseTreeFile(tree)).toThrow(message);
  });
});
