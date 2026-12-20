/** One change: the version to go back to, or forward to once it is undone. */
export interface Step<T> {
  version: T;
  /** Finishes a message such as "Undid: move Ben". */
  what: string;
  /** Which view the change was made in. The store gives every view of the tree a new number. */
  view: number;
}

/** Older and newer versions for undo and redo. The current version lives outside, in the store. */
export interface History<T> {
  past: Step<T>[];
  future: Step<T>[];
  /** Set while someone is typing in one box, so that a burst of typing is undone in one go. */
  typing: { key: string; at: number } | null;
}

const MAX_STEPS = 100;
const TYPING_PAUSE_MS = 1500;

export const emptyHistory = <T>(): History<T> => ({ past: [], future: [], typing: null });

/**
 * Adds a step, which holds the version that was just replaced.
 * Edits with the same typing key, made close together in the same view, count as one step and keep its description.
 */
export function record<T>(history: History<T>, step: Step<T>, typingKey: string | null, now: number): History<T> {
  const { past, typing } = history;
  const typingNext = typingKey === null ? null : { key: typingKey, at: now };
  const isSameBurst = typing && typing.key === typingKey && now - typing.at < TYPING_PAUSE_MS;
  if (isSameBurst && past.at(-1)?.view === step.view) return { past, future: [], typing: typingNext };
  return { past: [...past, step].slice(-MAX_STEPS), future: [], typing: typingNext };
}

interface Result<T> {
  history: History<T>;
  current: T;
  /** The description of the step that was undone or redone. */
  what: string;
}

export function undo<T>(history: History<T>, current: T): Result<T> | null {
  const step = history.past.at(-1);
  if (step === undefined) return null;
  const undone = { ...step, version: current };
  return {
    current: step.version,
    what: step.what,
    history: { past: history.past.slice(0, -1), future: [undone, ...history.future], typing: null },
  };
}

export function redo<T>(history: History<T>, current: T): Result<T> | null {
  const step = history.future[0];
  if (step === undefined) return null;
  const redone = { ...step, version: current };
  return {
    current: step.version,
    what: step.what,
    history: { past: [...history.past, redone], future: history.future.slice(1), typing: null },
  };
}

/** 'blocked' means there is a step, but it belongs to another view. */
export type StepStatus = 'none' | 'blocked' | 'ready';

function statusOf<T>(step: Step<T> | undefined, view: number | null): StepStatus {
  if (step === undefined) return 'none';
  return view === null || step.view === view ? 'ready' : 'blocked';
}

/** Whether the next undo is allowed. A view of null means everyone is visible, and then every step is. */
export const undoStatus = <T>({ past }: History<T>, view: number | null) => statusOf(past.at(-1), view);
export const redoStatus = <T>({ future }: History<T>, view: number | null) => statusOf(future[0], view);
