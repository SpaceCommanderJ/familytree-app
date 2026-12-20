import { describe, expect, it } from 'vitest';
import sample from '../data/sampleFamily.json';
import { addPerson, removePerson } from './edits';
import { shareParentLines } from './parentLines';
import { parseTreeFile } from './validate';
import {
  bringBack,
  describeShown,
  EVERYONE,
  goBack,
  hide,
  isGroupVisible,
  showAlso,
  showOnly,
  visibleLines,
  withDirectRelatives,
  withoutMissing,
  type Visibility,
} from './visibility';

const tree = parseTreeFile(sample);
const { family } = tree;
const shown = (view: Visibility) => family.people.map(({ id }) => id).filter((id) => !view.hidden.includes(id)).sort();
const anna = ['anna', 'ben', 'david', 'leo', 'maya', 'rose', 'sam', 'tom'];
const ben = ['anna', 'ben', 'noah', 'priya', 'rose', 'sam'];

describe('withDirectRelatives', () => {
  it('finds parents, children, siblings, and partners past and present', () => {
    expect([...withDirectRelatives(family, 'anna')].sort()).toEqual(anna);
    expect([...withDirectRelatives(family, 'ben')].sort()).toEqual(ben);
    expect([...withDirectRelatives(family, 'jo')]).toEqual(['jo']);
  });

  it('finds half and step siblings', () => {
    expect([...withDirectRelatives(family, 'maya')].sort()).toEqual(['anna', 'leo', 'maya', 'tom', 'zoe']);
  });

  it('finds siblings who share parents but have no sibling line', () => {
    const relationships = family.relationships.filter((rel) => rel.type !== 'sibling');
    expect(withDirectRelatives({ ...family, relationships }, 'anna')).toContain('ben');
    expect(withDirectRelatives({ ...family, relationships }, 'maya')).toContain('leo');
  });
});

describe('moving between views', () => {
  const first = showOnly(EVERYONE, family, 'anna');
  const second = showOnly(first, family, 'ben');

  it('shows only direct relatives, replacing the view each time', () => {
    expect(shown(first)).toEqual(anna);
    expect(shown(second)).toEqual(ben);
  });

  it('goes back one view at a time', () => {
    expect(shown(goBack(second, family))).toEqual(anna);
    expect(goBack(goBack(second, family), family)).toEqual(EVERYONE);
    expect(goBack(EVERYONE, family)).toBe(EVERYONE);
  });

  it("adds someone else's relatives", () => {
    const both = showAlso(first, family, 'ben');
    expect(shown(both)).toEqual([...new Set([...anna, ...ben])].sort());
    expect(shown(goBack(both, family))).toEqual(anna);
    expect(showAlso(EVERYONE, family, 'ben')).toBe(EVERYONE);
  });

  it('hides and brings back one person', () => {
    const without = hide(EVERYONE, 'tom');
    expect(shown(without)).not.toContain('tom');
    expect(bringBack(without, 'tom')).toBe(EVERYONE);
    expect(shown(bringBack(first, 'zoe'))).toContain('zoe');
  });

  it('asking for the same view again adds no extra step back', () => {
    expect(showOnly(first, family, 'anna')).toBe(first);
    expect(hide(first, 'jo')).toBe(first);
  });

  it('never hides someone new, even after going back', () => {
    const bigger = addPerson(tree, { id: 'new', name: 'Ada' }, { x: 0, y: 0 }).family;
    expect(second.hidden).not.toContain('new');
    expect(goBack(second, bigger).hidden).not.toContain('new');
  });

  it('forgets hidden people who leave the tree', () => {
    expect(withoutMissing(hide(EVERYONE, 'jo'), removePerson(tree, 'jo').family)).toBe(EVERYONE);
    expect(withoutMissing(first, family)).toBe(first);
    expect(goBack(second, removePerson(tree, 'jo').family).hidden).not.toContain('jo');
  });
});

describe('describeShown', () => {
  const first = showOnly(EVERYONE, family, 'anna');

  it('says whose relatives are shown', () => {
    expect(describeShown(first, family)).toBe("Anna's direct relatives: 8 of 12 people");
    expect(describeShown(showAlso(first, family, 'ben'), family)).toBe("Anna's and Ben's direct relatives: 10 of 12 people");
    expect(describeShown(EVERYONE, family)).toBeNull();
  });

  it('only makes claims that are still true', () => {
    expect(describeShown(hide(first, 'tom'), family)).toBe('Showing 7 of 12 people');
    expect(describeShown(bringBack(hide(first, 'tom'), 'tom'), family)).toBe("Anna's direct relatives: 8 of 12 people");
    expect(describeShown(hide(EVERYONE, 'tom'), family)).toBe('Showing 11 of 12 people');
  });
});

it('a group is visible while any of its members are, or when it is empty', () => {
  const choice = family.groups.find((group) => group.id === 'group-choice')!;
  expect(isGroupVisible(choice, new Set(['jo']))).toBe(true);
  expect(isGroupVisible(choice, new Set(['jo', 'maya']))).toBe(false);
  expect(isGroupVisible({ ...choice, memberIds: [] }, new Set(['jo']))).toBe(true);
});

describe('visibleLines', () => {
  it('leaves out lines to hidden people, so a child with one visible parent gets a normal arrow', () => {
    const lines = visibleLines(family.relationships, new Set(['david']), []);
    expect(lines.some((rel) => rel.id === 'rel-david-leo')).toBe(false);
    expect(shareParentLines(lines).single.map((line) => line.id)).toEqual(['rel-anna-leo']);
  });

  it('leaves out whole types of line', () => {
    expect(visibleLines(family.relationships, new Set(), [])).toEqual(family.relationships);
    const lines = visibleLines(family.relationships, new Set(), ['partner', 'sibling']);
    expect(new Set(lines.map((rel) => rel.type))).toEqual(new Set(['parent']));
    // Without partner lines there is nothing for a shared arrow to start from.
    expect(shareParentLines(lines).couples).toEqual([]);
  });
});
