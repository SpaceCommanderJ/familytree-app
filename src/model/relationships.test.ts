import { describe, expect, it } from 'vitest';
import sample from '../data/sampleFamily.json';
import {
  choicesFor,
  describeRelationship,
  findBetween,
  isPossible,
  isSameRelationship,
  removeRelationship,
  setRelationship,
} from './relationships';
import type { TreeFile } from './types';
import { parseTreeFile } from './validate';

const tree = parseTreeFile(sample);
const count = (t: TreeFile) => t.family.relationships.length;

describe('setRelationship', () => {
  it('adds a line between two people who had none', () => {
    const next = setRelationship(tree, { type: 'sibling', a: 'leo', b: 'zoe', kind: 'half' }, 'new');
    expect(count(next)).toBe(count(tree) + 1);
    expect(findBetween(next.family.relationships, 'zoe', 'leo')).toEqual({ id: 'new', type: 'sibling', a: 'leo', b: 'zoe', kind: 'half' });
    expect(() => parseTreeFile(next)).not.toThrow();
  });

  it('replaces the line two people already have, keeping its id', () => {
    const next = setRelationship(tree, { type: 'partner', a: 'david', b: 'anna', status: 'separated' }, 'new');
    expect(count(next)).toBe(count(tree));
    expect(findBetween(next.family.relationships, 'anna', 'david')).toMatchObject({ id: 'rel-anna-david', status: 'separated' });
  });

  it('changes nothing when it is already so, impossible, or about someone unknown', () => {
    expect(setRelationship(tree, { type: 'partner', a: 'david', b: 'anna', status: 'current' }, 'new')).toBe(tree);
    expect(setRelationship(tree, { type: 'parent', parentId: 'maya', childId: 'rose' }, 'new')).toBe(tree);
    expect(setRelationship(tree, { type: 'parent', parentId: 'maya', childId: 'nobody' }, 'new')).toBe(tree);
  });
});

describe('isPossible', () => {
  it('stops anyone being their own ancestor', () => {
    expect(isPossible(tree.family, { type: 'parent', parentId: 'maya', childId: 'rose' })).toBe(false);
    expect(isPossible(tree.family, { type: 'parent', parentId: 'maya', childId: 'maya' })).toBe(false);
  });

  it('stops a grandparent being a partner or sibling, in either order', () => {
    expect(isPossible(tree.family, { type: 'partner', a: 'rose', b: 'maya', status: 'current' })).toBe(false);
    expect(isPossible(tree.family, { type: 'sibling', a: 'maya', b: 'rose', kind: 'full' })).toBe(false);
  });

  it('lets a grandparent adopt, and a step-parent adopt', () => {
    expect(isPossible(tree.family, { type: 'parent', parentId: 'rose', childId: 'maya' })).toBe(true);
    expect(isPossible(tree.family, { type: 'parent', parentId: 'david', childId: 'maya' })).toBe(true);
  });

  it('lets a parent line drawn the wrong way round be flipped', () => {
    expect(isPossible(tree.family, { type: 'parent', parentId: 'maya', childId: 'anna' })).toBe(true);
  });

  it('finishes even if a file contains a loop', () => {
    const looped = structuredClone(tree.family);
    looped.relationships.push({ id: 'loop', type: 'parent', parentId: 'maya', childId: 'rose' });
    expect(isPossible(looped, { type: 'partner', a: 'jo', b: 'maya', status: 'current' })).toBe(true);
  });
});

describe('isSameRelationship', () => {
  it('ignores order for partners and siblings but not for parents', () => {
    const [aParent, bParent, partners] = choicesFor('a', 'b') as [never, never, never];
    expect(isSameRelationship(partners, { type: 'partner', a: 'b', b: 'a', status: 'current' })).toBe(true);
    expect(isSameRelationship(aParent, bParent)).toBe(false);
  });

  it('tells all the choices apart', () => {
    const choices = choicesFor('a', 'b');
    for (const one of choices) expect(choices.filter((two) => isSameRelationship(one, two))).toEqual([one]);
  });
});

it('removeRelationship removes only that line', () => {
  const next = removeRelationship(tree, 'rel-maya-leo');
  expect(next.family.relationships).toEqual(tree.family.relationships.filter((rel) => rel.id !== 'rel-maya-leo'));
  expect(removeRelationship(tree, 'nothing')).toBe(tree);
});

it('describeRelationship reads naturally', () => {
  expect(choicesFor('Anna', 'Maya').map((rel) => describeRelationship(rel, (id) => id))).toEqual([
    "Anna is Maya's parent",
    "Maya is Anna's parent",
    'Anna and Maya are partners',
    'Anna and Maya used to be partners',
    'Anna and Maya are siblings',
    'Anna and Maya are half-siblings',
    'Anna and Maya are step-siblings',
  ]);
});
