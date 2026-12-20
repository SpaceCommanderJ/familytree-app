import { describe, expect, it } from 'vitest';
import sample from '../data/sampleFamily.json';
import { updatePerson } from './edits';
import { parseTreeFile } from './validate';
import * as wording from './wording';

const tree = parseTreeFile(sample);
const spot = tree.canvas.people;

describe('changes to a person', () => {
  it('says which detail changed', () => {
    expect(wording.updatingPerson(tree, 'ben', { name: 'B' })).toBe("change Ben's name");
    expect(wording.updatingPerson(tree, 'maya', { birthday: '2015-01-02' })).toBe("change Maya's birthday");
    expect(wording.updatingPerson(tree, 'maya', { gender: undefined })).toBe("change Maya's gender");
    expect(wording.updatingPerson(tree, 'sam', { relationshipLabel: 'Pop' })).toBe('change what you call Sam');
    expect(wording.updatingPerson(tree, 'jo', { livesIn: 'Rome' })).toBe('change where Jo lives');
    expect(wording.updatingPerson(tree, 'jo', { funFacts: '' })).toBe("change Jo's fun facts");
    expect(wording.updatingPerson(tree, 'jo', { funFacts: '', livesIn: '' })).toBe("change Jo's details");
  });

  it('tells adding, changing and removing a photo apart', () => {
    const withPhoto = updatePerson(tree, 'anna', { photo: 'data:image/jpeg;base64,AAAA' });
    expect(wording.updatingPerson(tree, 'anna', { photo: 'data:new' })).toBe("add Anna's photo");
    expect(wording.updatingPerson(withPhoto, 'anna', { photo: 'data:new' })).toBe("change Anna's photo");
    expect(wording.updatingPerson(withPhoto, 'anna', { photo: undefined })).toBe("remove Anna's photo");
  });

  it('names one person who moves, and counts several', () => {
    const moved = (id: string) => ({ x: spot[id]!.x + 5, y: spot[id]!.y });
    expect(wording.movingPeople(tree, { ben: moved('ben') })).toBe('move Ben');
    expect(wording.movingPeople(tree, { ben: moved('ben'), jo: spot.jo! })).toBe('move Ben');
    expect(wording.movingPeople(tree, { ben: moved('ben'), jo: moved('jo') })).toBe('move 2 people');
  });

  it('covers removing someone and choosing who you are', () => {
    expect(wording.removingPerson(tree, 'tom')).toBe('remove Tom');
    expect(wording.settingWhoAmI(tree, 'maya')).toBe('set "Who am I?" to Maya');
    expect(wording.settingWhoAmI(tree, undefined)).toBe('hide the "Who am I?" labels');
  });
});

describe('changes to a group', () => {
  it('names the group, and the person if there is one', () => {
    expect(wording.updatingGroup(tree, 'group-ours', { color: '#a8c5b5' })).toBe('change the color of Our Family');
    expect(wording.updatingGroup(tree, 'group-ours', { shape: 'snug' })).toBe('change the shape of Our Family');
    expect(wording.settingMembership(tree, 'group-ours', 'zoe', true)).toBe('add Zoe to Our Family');
    expect(wording.settingMembership(tree, 'group-ours', 'zoe', false)).toBe('take Zoe out of Our Family');
    expect(wording.removingGroup(tree, 'group-choice')).toBe('remove the group Family of Choice');
  });

  it('says how many people move along', () => {
    const withMembers = (memberIds: string[]) => ({
      ...tree,
      family: { ...tree.family, groups: [{ ...tree.family.groups[0]!, memberIds }] },
    });
    expect(wording.movingGroup(tree, 'group-ours')).toBe('move Our Family and the 5 people in it');
    expect(wording.movingGroup(withMembers(['jo']), 'group-ours')).toBe('move Our Family and the 1 person in it');
    expect(wording.movingGroup(withMembers([]), 'group-ours')).toBe('move Our Family');
  });
});

it('tells new, changed and removed lines apart', () => {
  expect(wording.connecting(tree, { type: 'partner', a: 'jo', b: 'tom', status: 'current' })).toBe('connect Jo and Tom');
  expect(wording.connecting(tree, { type: 'partner', a: 'anna', b: 'david', status: 'separated' })).toBe(
    'change how Anna and David are related',
  );
  expect(wording.disconnecting(tree, 'rel-anna-leo')).toBe('remove the line between Anna and Leo');
});
