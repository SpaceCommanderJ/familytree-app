import { describe, expect, it } from 'vitest';
import sample from '../data/sampleFamily.json';
import { addPerson, findFreeSpot, movePeople, removePerson, setWhoAmI, updatePerson } from './edits';
import { parseTreeFile } from './validate';

const tree = parseTreeFile(sample);
const original = structuredClone(tree);
const person = (from: typeof tree, id: string) => from.family.people.find((p) => p.id === id);

describe('addPerson', () => {
  it('adds the person and their position, leaving the old tree alone', () => {
    const next = addPerson(tree, { id: 'new', name: 'Ada' }, { x: 5, y: 6 });
    expect(person(next, 'new')).toEqual({ id: 'new', name: 'Ada' });
    expect(next.canvas.people.new).toEqual({ x: 5, y: 6 });
    expect(() => parseTreeFile(next)).not.toThrow();
    expect(tree).toEqual(original);
  });
});

describe('updatePerson', () => {
  it('changes only the given details', () => {
    const next = updatePerson(tree, 'maya', { livesIn: 'Paris' });
    expect(person(next, 'maya')).toEqual({ ...person(tree, 'maya'), livesIn: 'Paris' });
  });

  it('removes details that are blank or undefined', () => {
    const next = updatePerson(tree, 'maya', { livesIn: '', gender: undefined });
    expect(person(next, 'maya')).not.toHaveProperty('livesIn');
    expect(person(next, 'maya')).not.toHaveProperty('gender');
  });

  it('keeps the old name when the new one is blank', () => {
    expect(person(updatePerson(tree, 'maya', { name: '  ' }), 'maya')?.name).toBe('Maya');
  });

  it('returns the same tree when nothing changes', () => {
    expect(updatePerson(tree, 'maya', { name: 'Maya' })).toBe(tree);
    expect(updatePerson(tree, 'nobody', { name: 'X' })).toBe(tree);
  });
});

describe('removePerson', () => {
  it('removes every trace of the person and leaves a valid tree', () => {
    const next = removePerson({ ...tree, whoAmI: 'maya' }, 'maya');
    expect(JSON.stringify(next)).not.toContain('"maya"');
    expect(next.family.people).toHaveLength(11);
    expect(() => parseTreeFile(next)).not.toThrow();
    expect(tree).toEqual(original);
  });
});

describe('movePeople', () => {
  it('moves only the given people', () => {
    const next = movePeople(tree, { leo: { x: 1, y: 2 }, nobody: { x: 0, y: 0 } });
    expect(next.canvas.people).toEqual({ ...tree.canvas.people, leo: { x: 1, y: 2 } });
  });

  it('returns the same tree when nobody moved', () => {
    expect(movePeople(tree, { leo: { ...tree.canvas.people.leo! } })).toBe(tree);
  });
});

describe('setWhoAmI', () => {
  it('sets, clears, and ignores unknown people', () => {
    const maya = setWhoAmI(tree, 'maya');
    expect(maya.whoAmI).toBe('maya');
    expect(() => parseTreeFile(maya)).not.toThrow();
    expect(setWhoAmI(maya, undefined)).not.toHaveProperty('whoAmI');
    expect(setWhoAmI(maya, 'nobody')).toBe(maya);
  });
});

describe('findFreeSpot', () => {
  it('uses the wanted spot when it is free', () => {
    expect(findFreeSpot({ x: 10, y: 20 }, [])).toEqual({ x: 10, y: 20 });
  });

  it('never covers another bubble, even after many adds in one place', () => {
    const spots: { x: number; y: number }[] = [];
    for (let i = 0; i < 30; i++) spots.push(findFreeSpot({ x: 0, y: 0 }, spots));
    for (const [i, a] of spots.entries()) {
      for (const b of spots.slice(i + 1)) {
        expect(Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y))).toBeGreaterThanOrEqual(190);
      }
    }
  });
});
