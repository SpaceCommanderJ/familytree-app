import { create } from 'zustand';
import sample from '../data/sampleFamily.json';
import * as edits from '../model/edits';
import * as groups from '../model/groups';
import { defaultGroupBox } from '../model/layout';
import { lineUp, type Centered } from '../model/lineUp';
import * as relationships from '../model/relationships';
import { parentPairs } from '../model/snapping';
import { SCHEMA_VERSION, type Box, type GroupShape, type Id, type Point, type TreeFile } from '../model/types';
import { parseTreeFile } from '../model/validate';
import * as views from '../model/visibility';
import * as wording from '../model/wording';
import { loadAutosave } from './autosave';
import { emptyHistory, record, redo, redoStatus, undo, undoStatus, type History, type StepStatus } from './history';

/** A new copy each time, so that autosave notices when the example is opened. */
export const exampleTree = (): TreeFile => parseTreeFile(structuredClone(sample));

export const emptyTree = (): TreeFile => ({
  schemaVersion: SCHEMA_VERSION,
  family: { people: [], relationships: [], groups: [] },
  canvas: { people: {}, groups: {} },
});

export interface Notice {
  text: string;
  /** Problems stay on screen until closed. */
  isProblem: boolean;
  /** Short messages, such as what was undone, don't stay as long as others. */
  isBrief?: boolean;
}

interface TreeStore {
  /** Everything that gets saved. */
  tree: TreeFile;
  history: History<TreeFile>;

  // Everything below is about the screen and isn't saved.

  /** The person or group whose panel is open. */
  selectedId: Id | null;
  /** True just after adding a person or group, so the panel can put the cursor in the name box. */
  isNew: boolean;
  /** The two people the relationship picker is asking about. */
  connecting: [Id, Id] | null;
  /** The pairs of people a shared arrow stands for, while asking which one to change. */
  choosing: [Id, Id][] | null;
  /** Groups that someone was just dragged into and could join. */
  offer: { personId: Id; groupIds: Id[] } | null;
  /** The box for choosing a tree: 'welcome' on the very first visit, 'open' from the toolbar. */
  startBox: 'welcome' | 'open' | null;
  notice: Notice | null;
  visibility: views.Visibility;
  /** Goes up whenever other people become visible, so that Undo knows which changes belong to this view. */
  viewNumber: number;
  hiddenLines: views.LineType[];
  /** Goes up when the canvas should fit everyone who is now visible on screen. */
  fitNumber: number;
  /** Goes up when a different tree is opened, so the canvas starts afresh and fits it on screen. */
  treeNumber: number;

  select: (id: Id | null) => void;
  addPerson: (near: Point) => void;
  updatePerson: (id: Id, changes: edits.PersonChanges) => void;
  removePerson: (id: Id) => void;
  movePeople: (moves: Record<Id, Point>) => void;
  /** Tidies up everyone who is visible and nearly in line. */
  lineUpEveryone: () => void;
  setWhoAmI: (id: Id | undefined) => void;

  addGroup: (name: string, color: string, middle: Point) => void;
  updateGroup: (id: Id, changes: { name?: string; color?: string }) => void;
  setShape: (id: Id, shape: GroupShape) => void;
  removeGroup: (id: Id) => void;
  moveGroup: (id: Id, to: Point) => void;
  resizeGroup: (id: Id, box: Box) => void;
  fitGroup: (id: Id) => void;
  setMembership: (groupId: Id, personId: Id, isMember: boolean) => void;
  answerOffer: (join: boolean) => void;

  startChoosing: (pairs: [Id, Id][]) => void;
  startConnecting: (a: Id, b: Id) => void;
  /** Closes the picker, and the question before it. */
  stopConnecting: () => void;
  /** Both of these also close the picker. */
  setRelationship: (rel: relationships.NewRelationship) => void;
  removeRelationship: (id: Id) => void;

  showOnly: (id: Id) => void;
  showAlso: (id: Id) => void;
  hidePerson: (id: Id) => void;
  bringBack: (id: Id) => void;
  goBack: () => void;
  showEveryone: () => void;
  toggleLines: (type: views.LineType) => void;

  undo: () => void;
  redo: () => void;
  /** `what` finishes a message such as "Undid: open the example family". */
  openTree: (tree: TreeFile, what: string, notice?: string) => void;
  /** Takes over a change made in another tab. */
  syncTree: (tree: TreeFile) => void;
  setStartBox: (box: TreeStore['startBox']) => void;
  setNotice: (notice: Notice | null) => void;
}

const autosave = loadAutosave();

/** Typing in one of these boxes is undone a burst at a time rather than a letter at a time. */
const TYPED_FIELDS = ['name', 'relationshipLabel', 'livesIn', 'funFacts'];

/** While anyone is hidden, only changes made in this view can be undone, so that nothing changes out of sight. */
const reachableView = ({ visibility, viewNumber }: TreeStore) => (visibility.hidden.length > 0 ? viewNumber : null);
export const canUndo = (state: TreeStore): StepStatus => undoStatus(state.history, reachableView(state));
export const canRedo = (state: TreeStore): StepStatus => redoStatus(state.history, reachableView(state));

const UNDO_BLOCKED =
  'That change was made before this view. Press Back to change the view, or Show everyone to undo older changes.';
const REDO_BLOCKED =
  'That change was undone before this view. Press Back to change the view, or Show everyone to redo older changes.';

/** Messages about undo and redo leave an open problem where it is. */
const unlessProblem = (state: TreeStore, text: string, isBrief = false): Notice =>
  state.notice?.isProblem ? state.notice : { text, isProblem: false, isBrief };

/** The history once the current tree is replaced. */
const withStep = ({ history, tree, viewNumber }: TreeStore, what: string, typingKey: string | null = null) =>
  record(history, { version: tree, what, view: viewNumber }, typingKey, Date.now());

export const useTreeStore = create<TreeStore>()((set, get) => {
  /**
   * Every change to the tree goes through here, so that every change can be undone.
   * `what` finishes a message such as "Undid: move Ben", and is worked out from the tree before the change.
   */
  const change = (
    what: string | ((before: TreeFile) => string),
    edit: (tree: TreeFile) => TreeFile,
    screen: Partial<TreeStore> = {},
    typingKey: string | null = null,
  ) =>
    set((state) => {
      const tree = edit(state.tree);
      if (tree === state.tree) return screen;
      return { ...screen, tree, history: withStep(state, typeof what === 'string' ? what : what(state.tree), typingKey) };
    });

  const step = (direction: typeof undo, status: typeof canUndo, done: string, whenBlocked: string) =>
    set((state) => {
      if (status(state) === 'blocked') return { notice: unlessProblem(state, whenBlocked) };
      const result = direction(state.history, state.tree);
      if (!result) return state;
      return {
        tree: result.current,
        history: result.history,
        notice: unlessProblem(state, `${done}: ${result.what}`, true),
        ...closeMissing(result.current, state),
      };
    });

  const closeMissing = (tree: TreeFile, { selectedId, visibility }: TreeStore) => ({
    selectedId: [...tree.family.people, ...tree.family.groups].some(({ id }) => id === selectedId) ? selectedId : null,
    connecting: null,
    choosing: null,
    offer: null,
    visibility: views.withoutMissing(visibility, tree.family),
  });

  /** Changes who is visible. This isn't a change to the tree, so it can't be undone, but Back does the same. */
  const look = (edit: (visibility: views.Visibility, family: TreeFile['family']) => views.Visibility) =>
    set((state) => {
      const { family } = state.tree;
      const visibility = edit(state.visibility, family);
      if (visibility === state.visibility) return state;
      const hidden = new Set(visibility.hidden);
      const group = family.groups.find(({ id }) => id === state.selectedId);
      const isGone = group ? !views.isGroupVisible(group, hidden) : hidden.has(state.selectedId ?? '');
      return {
        visibility,
        viewNumber: views.showsSamePeople(visibility, state.visibility) ? state.viewNumber : state.viewNumber + 1,
        fitNumber: state.fitNumber + 1,
        selectedId: isGone ? null : state.selectedId,
      };
    });

  return {
    tree: autosave.status === 'ok' ? autosave.tree : exampleTree(),
    history: emptyHistory(),
    selectedId: null,
    isNew: false,
    connecting: null,
    choosing: null,
    offer: null,
    startBox: autosave.status === 'ok' ? null : 'welcome',
    notice:
      autosave.status === 'damaged'
        ? { text: "Your last tree couldn't be read. If you saved a file, open it now.", isProblem: true }
        : null,
    visibility: views.EVERYONE,
    viewNumber: 0,
    hiddenLines: [],
    fitNumber: 0,
    treeNumber: 0,

    select: (id) => set((state) => (state.selectedId === id ? state : { selectedId: id, isNew: false })),

    addPerson: (near) => {
      const id = crypto.randomUUID();
      change(
        'add a new person',
        (tree) => {
          const spot = edits.findFreeSpot(near, Object.values(tree.canvas.people));
          return edits.addPerson(tree, { id, name: 'New person' }, spot);
        },
        { selectedId: id, isNew: true },
      );
    },

    updatePerson: (id, changes) => {
      const field = Object.keys(changes).join();
      change(
        (tree) => wording.updatingPerson(tree, id, changes),
        (tree) => edits.updatePerson(tree, id, changes),
        {},
        TYPED_FIELDS.includes(field) ? `${id} ${field}` : null,
      );
    },

    removePerson: (id) =>
      change((tree) => wording.removingPerson(tree, id), (tree) => edits.removePerson(tree, id), { selectedId: null }),
    setWhoAmI: (id) => change((tree) => wording.settingWhoAmI(tree, id), (tree) => edits.setWhoAmI(tree, id)),
    movePeople: (moves) => {
      const { tree: before, visibility } = get();
      const hidden = new Set(visibility.hidden);
      change((tree) => wording.movingPeople(tree, moves), (tree) => edits.movePeople(tree, moves));
      for (const [personId, to] of Object.entries(moves)) {
        const from = before.canvas.people[personId];
        const groupIds = from ? groups.groupsEntered(before, personId, from, to, hidden) : [];
        if (groupIds.length > 0) set({ offer: { personId, groupIds } });
      }
    },

    lineUpEveryone: () => {
      const { tree, visibility } = get();
      const spots = Object.entries(tree.canvas.people);
      const isHidden = (id: Id) => visibility.hidden.includes(id);
      const lines = views.visibleLines(tree.family.relationships, new Set(visibility.hidden), []);
      const pairs = tree.family.people.flatMap(({ id }) => parentPairs(lines, id).map((pair): Centered => [id, ...pair]));
      const moves = lineUp(
        Object.fromEntries(spots.filter(([id]) => !isHidden(id))),
        spots.filter(([id]) => isHidden(id)).map(([, spot]) => spot),
        pairs,
      );
      // Nobody was dragged anywhere, so this never asks about joining a group.
      if (Object.keys(moves).length > 0) change('line everyone up', (before) => edits.movePeople(before, moves));
      else set({ notice: { text: 'There is nobody left to line up.', isProblem: false } });
    },

    addGroup: (name, color, middle) => {
      const id = crypto.randomUUID();
      change(
        wording.addingGroup(name),
        (tree) => groups.addGroup(tree, { id, name, color, memberIds: [] }, defaultGroupBox(middle)),
        { selectedId: id, isNew: true },
      );
    },
    updateGroup: (id, changes) =>
      change(
        (tree) => wording.updatingGroup(tree, id, changes),
        (tree) => groups.updateGroup(tree, id, changes),
        {},
        'name' in changes ? `${id} name` : null,
      ),
    setShape: (id, shape) =>
      change((tree) => wording.updatingGroup(tree, id, { shape }), (tree) => groups.setShape(tree, id, shape)),
    removeGroup: (id) =>
      change((tree) => wording.removingGroup(tree, id), (tree) => groups.removeGroup(tree, id), { selectedId: null }),
    moveGroup: (id, to) => change((tree) => wording.movingGroup(tree, id), (tree) => groups.moveGroup(tree, id, to)),
    resizeGroup: (id, box) =>
      change((tree) => wording.resizingGroup(tree, id), (tree) => groups.resizeGroup(tree, id, box)),
    fitGroup: (id) => change((tree) => wording.fittingGroup(tree, id), (tree) => groups.fitGroup(tree, id)),
    setMembership: (groupId, personId, isMember) =>
      change(
        (tree) => wording.settingMembership(tree, groupId, personId, isMember),
        (tree) => groups.setMembership(tree, groupId, personId, isMember),
      ),

    answerOffer: (join) => {
      const { offer } = get();
      const [groupId, ...rest] = offer?.groupIds ?? [];
      if (!offer || groupId === undefined) return;
      const next = { offer: rest.length > 0 ? { ...offer, groupIds: rest } : null };
      if (!join) return set(next);
      change(
        (tree) => wording.settingMembership(tree, groupId, offer.personId, true),
        (tree) => groups.setMembership(tree, groupId, offer.personId, true),
        next,
      );
    },

    startChoosing: (pairs) => set({ choosing: pairs }),
    startConnecting: (a, b) => set({ connecting: [a, b], choosing: null }),
    stopConnecting: () => set({ connecting: null, choosing: null }),
    setRelationship: (rel) =>
      change(
        (tree) => wording.connecting(tree, rel),
        (tree) => relationships.setRelationship(tree, rel, crypto.randomUUID()),
        { connecting: null },
      ),
    removeRelationship: (id) =>
      change(
        (tree) => wording.disconnecting(tree, id),
        (tree) => relationships.removeRelationship(tree, id),
        { connecting: null },
      ),

    showOnly: (id) => look((visibility, family) => views.showOnly(visibility, family, id)),
    showAlso: (id) => look((visibility, family) => views.showAlso(visibility, family, id)),
    hidePerson: (id) => look((visibility) => views.hide(visibility, id)),
    bringBack: (id) => look((visibility) => views.bringBack(visibility, id)),
    goBack: () => look(views.goBack),
    showEveryone: () => look(() => views.EVERYONE),
    toggleLines: (type) =>
      set(({ hiddenLines }) => ({
        hiddenLines: hiddenLines.includes(type) ? hiddenLines.filter((other) => other !== type) : [...hiddenLines, type],
      })),

    undo: () => step(undo, canUndo, 'Undid', UNDO_BLOCKED),
    redo: () => step(redo, canRedo, 'Redid', REDO_BLOCKED),

    openTree: (tree, what, text) =>
      set((state) => ({
        tree,
        // On the first visit there is nothing worth going back to.
        history: state.startBox === 'welcome' ? emptyHistory() : withStep(state, what),
        selectedId: null,
        connecting: null,
        choosing: null,
        offer: null,
        startBox: null,
        notice: text ? { text, isProblem: false } : null,
        visibility: views.EVERYONE,
        hiddenLines: [],
        treeNumber: state.treeNumber + 1,
      })),

    syncTree: (tree) =>
      set((state) => ({
        tree,
        history: withStep(state, 'use a change from another tab'),
        startBox: null,
        ...closeMissing(tree, state),
      })),

    setStartBox: (startBox) => set({ startBox }),
    setNotice: (notice) => set({ notice }),
  };
});
