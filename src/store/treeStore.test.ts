import { beforeEach, describe, expect, it } from 'vitest';
import { canRedo, canUndo, exampleTree, useTreeStore } from './treeStore';

const store = () => useTreeStore.getState();

describe('lineUpEveryone', () => {
  beforeEach(() => store().openTree(exampleTree(), 'open the example family'));

  it('is one undo step, and does nothing the second time', () => {
    const { x, y } = store().tree.canvas.people.leo!;
    store().movePeople({ leo: { x, y: y + 15 } });
    const before = store();
    store().lineUpEveryone();
    const tidy = store().tree;
    expect(tidy.canvas.people.leo!.y).toBe(y);
    expect(tidy.canvas.groups).toBe(before.tree.canvas.groups);
    expect(tidy.family).toBe(before.tree.family);
    expect(store().history.past).toHaveLength(before.history.past.length + 1);
    store().lineUpEveryone();
    expect(store().tree).toBe(tidy);
    store().undo();
    expect(store().tree).toBe(before.tree);
  });

  it('keeps the arrows in the example straight', () => {
    store().lineUpEveryone();
    const { ben, priya, noah, anna, david, leo } = store().tree.canvas.people;
    expect(noah!.x).toBeCloseTo((ben!.x + priya!.x) / 2, 1);
    expect(leo!.x).toBeCloseTo((anna!.x + david!.x) / 2, 1);
  });

  it('leaves hidden people where they are', () => {
    const { x, y } = store().tree.canvas.people.noah!;
    store().movePeople({ noah: { x, y: y + 15 } });
    store().hidePerson('noah');
    store().lineUpEveryone();
    expect(store().tree.canvas.people.noah).toEqual({ x, y: y + 15 });
  });
});

describe('showing and hiding', () => {
  beforeEach(() => store().openTree(exampleTree(), 'open the example family'));

  it('never touches the tree or the undo steps', () => {
    const { tree, history } = store();
    store().showOnly('anna');
    store().hidePerson('tom');
    store().toggleLines('sibling');
    expect(store().tree).toBe(tree);
    expect(store().history).toBe(history);
  });

  it('closes the panel of someone who becomes hidden, and only then', () => {
    store().select('noah');
    store().showOnly('ben');
    expect(store().selectedId).toBe('noah');
    store().showOnly('anna');
    expect(store().selectedId).toBeNull();
    store().select('group-choice');
    store().showOnly('ben');
    expect(store().selectedId).toBeNull();
  });

  it('always shows someone new, also after undo and redo', () => {
    store().showOnly('jo');
    store().addPerson({ x: 0, y: 0 });
    const id = store().selectedId!;
    expect(store().visibility.hidden).not.toContain(id);
    store().undo();
    expect(store().tree.family.people.some((person) => person.id === id)).toBe(false);
    store().redo();
    expect(store().tree.family.people.some((person) => person.id === id)).toBe(true);
    expect(store().visibility.hidden).not.toContain(id);
  });

  it('shows everything again when a tree is opened', () => {
    store().showOnly('anna');
    store().toggleLines('parent');
    store().openTree(exampleTree(), 'open the example family');
    expect(store().visibility.hidden).toEqual([]);
    expect(store().hiddenLines).toEqual([]);
  });

  it('asks the canvas to fit only when who is visible changes', () => {
    const before = store().fitNumber;
    store().showOnly('anna');
    store().showOnly('anna');
    store().toggleLines('parent');
    expect(store().fitNumber).toBe(before + 1);
  });

  it('never offers a hidden group', () => {
    const { tom, maya } = store().tree.canvas.people;
    store().showOnly('tom');
    store().hidePerson('maya');
    store().hidePerson('anna');
    store().movePeople({ tom: maya! });
    expect(store().offer).toBeNull();
    store().showEveryone();
    store().movePeople({ tom: tom! });
    store().movePeople({ tom: maya! });
    expect(store().offer?.groupIds).toContain('group-ours');
  });
});

describe('undo while someone is hidden', () => {
  const livesIn = (id: string) => store().tree.family.people.find((person) => person.id === id)!.livesIn;
  const status = () => [canUndo(store()), canRedo(store())];
  const before = livesIn('jo');

  beforeEach(() => {
    store().showEveryone();
    store().openTree(exampleTree(), 'open the example family');
    store().setNotice(null);
    store().updatePerson('jo', { livesIn: 'Paris' });
  });

  it('leaves earlier changes alone and says why', () => {
    store().showOnly('anna');
    expect(status()).toEqual(['blocked', 'none']);
    const { tree, history } = store();
    store().undo();
    expect(store().tree).toBe(tree);
    expect(store().history).toBe(history);
    expect(store().notice?.text).toMatch(/^That change was made before this view\. .* undo older changes\.$/);
  });

  it('covers changes made in this view, and everything once everyone is visible', () => {
    const annaBefore = livesIn('anna');
    store().showOnly('anna');
    store().updatePerson('anna', { livesIn: 'Rome' });
    expect(status()).toEqual(['ready', 'none']);
    store().undo();
    expect([livesIn('anna'), livesIn('jo')]).toEqual([annaBefore, 'Paris']);
    expect(status()).toEqual(['blocked', 'ready']);
    store().redo();
    expect(livesIn('anna')).toBe('Rome');
    store().showEveryone();
    store().undo();
    store().undo();
    expect(livesIn('jo')).toBe(before);
    store().redo();
    store().redo();
    expect([livesIn('anna'), livesIn('jo')]).toEqual(['Rome', 'Paris']);
  });

  it('starts again with every change of view, including going back to an earlier one', () => {
    store().showOnly('anna');
    store().updatePerson('anna', { livesIn: 'Rome' });
    store().undo();
    store().hidePerson('tom');
    expect(status()).toEqual(['blocked', 'blocked']);
    store().redo();
    expect(store().notice?.text).toMatch(/^That change was undone before this view\. .* redo older changes\.$/);
    store().goBack();
    expect(status()).toEqual(['blocked', 'blocked']);
    store().goBack();
    expect(status()).toEqual(['ready', 'ready']);
  });

  it('does not start again when the same people stay visible', () => {
    store().showOnly('leo');
    store().updatePerson('leo', { livesIn: 'Rome' });
    store().showOnly('leo');
    store().toggleLines('parent');
    expect(canUndo(store())).toBe('ready');
  });

  it('does not join typing from before and after the view changed', () => {
    store().updatePerson('anna', { name: 'Ann' });
    store().showOnly('anna');
    store().updatePerson('anna', { name: 'An' });
    store().undo();
    expect(store().tree.family.people.find(({ id }) => id === 'anna')!.name).toBe('Ann');
    expect(canUndo(store())).toBe('blocked');
  });

  it('keeps an open problem on screen', () => {
    const problem = { text: 'Oh no', isProblem: true };
    store().setNotice(problem);
    store().showOnly('anna');
    store().undo();
    expect(store().notice).toBe(problem);
  });
});

describe('what undo and redo say', () => {
  beforeEach(() => {
    store().openTree(exampleTree(), 'open the example family');
    store().setNotice(null);
  });

  /** Undoes and redoes the last change, and returns what both messages called it. */
  const said = () => {
    store().undo();
    const undid = store().notice!;
    store().redo();
    const redid = store().notice!;
    expect([undid.isBrief, redid.isBrief]).toEqual([true, true]);
    expect(undid.text.replace('Undid: ', '')).toBe(redid.text.replace('Redid: ', ''));
    return undid.text;
  };

  it('describes every kind of change', () => {
    const { x, y } = store().tree.canvas.people.ben!;
    const changes: [string, () => void][] = [
      ['add a new person', () => store().addPerson({ x: 0, y: 0 })],
      ["add Anna's photo", () => store().updatePerson('anna', { photo: 'data:a' })],
      ["change Anna's photo", () => store().updatePerson('anna', { photo: 'data:b' })],
      ["remove Anna's photo", () => store().updatePerson('anna', { photo: undefined })],
      ['move Ben', () => store().movePeople({ ben: { x, y: y + 12 } })],
      ['line everyone up', () => store().lineUpEveryone()],
      ['set "Who am I?" to Maya', () => store().setWhoAmI('maya')],
      ['add the group Cousins', () => store().addGroup('Cousins', '#a8c5b5', { x: 0, y: 0 })],
      ['change the name of Our Family', () => store().updateGroup('group-ours', { name: 'Us' })],
      ['change the shape of Us', () => store().setShape('group-ours', 'rectangle')],
      ['resize Us', () => store().resizeGroup('group-ours', { x: 0, y: 0, width: 900, height: 900 })],
      ['fit Us around its people', () => store().fitGroup('group-ours')],
      ['move Us and the 5 people in it', () => store().moveGroup('group-ours', { x: 1, y: 1 })],
      ['take Zoe out of Us', () => store().setMembership('group-ours', 'zoe', false)],
      ['remove the group Us', () => store().removeGroup('group-ours')],
      ['connect Jo and Tom', () => store().setRelationship({ type: 'partner', a: 'jo', b: 'tom', status: 'current' })],
      ['remove the line between Anna and Leo', () => store().removeRelationship('rel-anna-leo')],
      ['remove Tom', () => store().removePerson('tom')],
      ['use a change from another tab', () => store().syncTree(exampleTree())],
      ['open smith.json', () => store().openTree(exampleTree(), 'open smith.json')],
    ];
    for (const [what, make] of changes) {
      const steps = store().history.past.length;
      make();
      expect([what, store().history.past.length]).toEqual([what, steps + 1]);
      expect(said()).toBe(`Undid: ${what}`);
    }
  });

  it('describes joining a group after being dragged into it', () => {
    store().movePeople({ tom: store().tree.canvas.people.leo! });
    while (store().offer && store().offer!.groupIds[0] !== 'group-ours') store().answerOffer(false);
    store().answerOffer(true);
    expect(said()).toBe('Undid: add Tom to Our Family');
  });

  it('gives a burst of typing the name from before it', () => {
    for (const name of ['Benj', 'Benja', 'Benjamin']) store().updatePerson('ben', { name });
    expect(said()).toBe("Undid: change Ben's name");
    store().undo();
    expect(store().tree.family.people.find(({ id }) => id === 'ben')!.name).toBe('Ben');
  });

  it('says nothing when there is nothing to undo, and leaves an open problem where it is', () => {
    store().redo();
    expect(store().notice).toBeNull();
    const problem = { text: 'Oh no', isProblem: true };
    store().setNotice(problem);
    store().undo();
    expect(store().notice).toBe(problem);
  });
});
