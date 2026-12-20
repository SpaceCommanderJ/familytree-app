import { describe, expect, it } from 'vitest';
import sample from '../data/sampleFamily.json';
import {
  addGroup,
  fitGroup,
  GROUP_COLORS,
  groupsEntered,
  moveGroup,
  nextColor,
  removeGroup,
  resizeGroup,
  setMembership,
  setShape,
  updateGroup,
} from './groups';
import { removePerson } from './edits';
import { isInCircle, isInRectangle } from './layout';
import type { TreeFile } from './types';
import { parseTreeFile } from './validate';

const tree = parseTreeFile(sample);
const original = structuredClone(tree);
const group = (t: TreeFile, id: string) => t.family.groups.find((g) => g.id === id)!;

it('the example has everyone inside their own circles and nobody in the wrong one', () => {
  for (const g of tree.family.groups) {
    const inside = tree.family.people.filter((p) => isInCircle(tree.canvas.groups[g.id]!, tree.canvas.people[p.id]!));
    expect(inside.map((p) => p.id).sort(), g.name).toEqual([...g.memberIds].sort());
  }
});

describe('adding, changing and removing', () => {
  const added = addGroup(tree, { id: 'new', name: 'Club', color: '#cdb6dc', memberIds: [] }, { x: 0, y: 0, width: 300, height: 300 });

  it('adds a group with its circle', () => {
    expect(group(added, 'new').name).toBe('Club');
    expect(() => parseTreeFile(added)).not.toThrow();
  });

  it('renames and recolors, ignoring blank names', () => {
    expect(group(updateGroup(added, 'new', { name: 'Team' }), 'new').name).toBe('Team');
    expect(group(updateGroup(added, 'new', { color: '#e0cf8f' }), 'new').color).toBe('#e0cf8f');
    expect(updateGroup(added, 'new', { name: ' ' })).toBe(added);
  });

  it('removes the group and its circle but keeps the people', () => {
    const next = removeGroup(tree, 'group-ours');
    expect(next.canvas.groups).not.toHaveProperty('group-ours');
    expect(next.family.people).toBe(tree.family.people);
    expect(() => parseTreeFile(next)).not.toThrow();
  });

  it('picks an unused color', () => {
    expect(tree.family.groups.map((g) => g.color)).not.toContain(nextColor(tree.family.groups));
    const full = GROUP_COLORS.map(({ value }, i) => ({ id: `${i}`, name: 'x', color: value, memberIds: [] }));
    expect(GROUP_COLORS.map((c) => c.value)).toContain(nextColor(full));
  });
});

describe('setMembership', () => {
  it('lets someone belong to several groups', () => {
    const next = setMembership(tree, 'group-extended', 'maya', true);
    expect(next.family.groups.filter((g) => g.memberIds.includes('maya'))).toHaveLength(3);
  });

  it('removes from one group only, and moves nothing', () => {
    const next = setMembership(tree, 'group-choice', 'maya', false);
    expect(group(next, 'group-ours').memberIds).toContain('maya');
    expect(group(next, 'group-choice').memberIds).toEqual(['jo']);
    expect(next.canvas).toBe(tree.canvas);
  });

  it('changes nothing when already so, or for someone unknown', () => {
    expect(setMembership(tree, 'group-ours', 'maya', true)).toBe(tree);
    expect(setMembership(tree, 'group-ours', 'nobody', true)).toBe(tree);
  });
});

describe('moving and resizing', () => {
  it('moves the circle with its members and nobody else', () => {
    const box = tree.canvas.groups['group-choice']!;
    const next = moveGroup(tree, 'group-choice', { x: box.x + 10, y: box.y - 20 });
    expect(next.canvas.groups['group-choice']).toEqual({ ...box, x: box.x + 10, y: box.y - 20 });
    const { jo, maya } = tree.canvas.people;
    expect(next.canvas.people).toEqual({
      ...tree.canvas.people,
      jo: { x: jo!.x + 10, y: jo!.y - 20 },
      maya: { x: maya!.x + 10, y: maya!.y - 20 },
    });
    expect(next.canvas.groups['group-ours']).toEqual(tree.canvas.groups['group-ours']);
    expect(tree).toEqual(original);
  });

  it('never shrinks a circle out of sight, and leaves people where they are', () => {
    const next = resizeGroup(tree, 'group-ours', { x: 0, y: 0, width: 5, height: 5 });
    expect(next.canvas.groups['group-ours']!.width).toBeGreaterThan(100);
    expect(next.canvas.people).toBe(tree.canvas.people);
  });

  it('fits the circle around everyone in the group', () => {
    const far = { ...tree, canvas: { ...tree.canvas, people: { ...tree.canvas.people, leo: { x: 3000, y: -900 } } } };
    const next = fitGroup(far, 'group-ours');
    for (const id of group(next, 'group-ours').memberIds) {
      expect(isInCircle(next.canvas.groups['group-ours']!, next.canvas.people[id]!)).toBe(true);
    }
  });
});

describe('setShape', () => {
  it('fits a rectangle closely around the members', () => {
    const next = setShape(tree, 'group-ours', 'rectangle');
    expect(group(next, 'group-ours').shape).toBe('rectangle');
    expect(next.canvas.groups['group-ours']).toEqual({ x: 110, y: 230, width: 700, height: 545 });
    expect(() => parseTreeFile(next)).not.toThrow();
    for (const id of group(next, 'group-ours').memberIds) {
      expect(isInRectangle(next.canvas.groups['group-ours']!, next.canvas.people[id]!)).toBe(true);
    }
    expect(fitGroup(next, 'group-ours')).toBe(next);
  });

  it('keeps an oval that already holds everyone, and fits one that does not', () => {
    const snug = setShape(tree, 'group-ours', 'snug');
    expect(snug.canvas).toBe(tree.canvas);
    expect(setShape(snug, 'group-ours', 'oval').canvas).toBe(tree.canvas);
    const back = setShape(setShape(tree, 'group-ours', 'rectangle'), 'group-ours', 'oval');
    for (const id of group(back, 'group-ours').memberIds) {
      expect(isInCircle(back.canvas.groups['group-ours']!, back.canvas.people[id]!)).toBe(true);
    }
  });

  it('changes nothing when it already has that shape', () => {
    expect(setShape(tree, 'group-ours', 'oval')).toBe(tree);
    const snug = setShape(tree, 'group-ours', 'snug');
    expect(fitGroup(snug, 'group-ours')).toBe(snug);
  });

  it('leaves an empty snug group where its last member was', () => {
    let snug = setShape(tree, 'group-choice', 'snug');
    snug = setMembership(snug, 'group-choice', 'maya', false);
    expect(snug.canvas).toBe(tree.canvas);
    for (const empty of [setMembership(snug, 'group-choice', 'jo', false), removePerson(snug, 'jo')]) {
      expect(empty.canvas.groups['group-choice']).toEqual({ x: -300, y: 442, width: 520, height: 440 });
    }
  });
});

describe('groupsEntered', () => {
  it('goes by the shape on screen', () => {
    // An L: down the left side, then along the bottom.
    const people = {
      ...tree.canvas.people,
      ...{ anna: { x: 0, y: 0 }, david: { x: 0, y: 280 }, maya: { x: 0, y: 560 }, leo: { x: 240, y: 560 }, zoe: { x: 480, y: 560 } },
    };
    const shaped = (shape: 'oval' | 'rectangle' | 'snug') =>
      fitGroup(setShape({ ...tree, canvas: { ...tree.canvas, people } }, 'group-ours', shape), 'group-ours');
    const far = { x: 3000, y: 3000 };
    const enters = (shape: 'oval' | 'rectangle' | 'snug', to: { x: number; y: number }) =>
      groupsEntered(shaped(shape), 'tom', far, to).includes('group-ours');
    expect(enters('rectangle', { x: 400, y: 100 })).toBe(true);
    expect(enters('snug', { x: 400, y: 100 })).toBe(false);
    expect(enters('snug', { x: 120, y: 560 })).toBe(true);
    // The very corner is inside an oval's box, but not the oval.
    const { x, y } = shaped('oval').canvas.groups['group-ours']!;
    expect(enters('oval', { x: x - 60, y: y - 40 })).toBe(false);
  });

  const { tom, anna, rose } = tree.canvas.people;

  it('finds circles someone was dragged into', () => {
    expect(groupsEntered(tree, 'tom', tom!, anna!)).toEqual(['group-ours']);
  });

  it('ignores groups they belong to, and circles they were already standing in', () => {
    expect(groupsEntered(tree, 'anna', tom!, anna!)).toEqual([]);
    expect(groupsEntered(tree, 'tom', anna!, { x: anna!.x + 5, y: anna!.y })).toEqual([]);
    expect(groupsEntered(tree, 'tom', anna!, tom!)).toEqual([]);
    expect(groupsEntered(tree, 'tom', anna!, rose!)).toEqual(['group-extended']);
  });
});
