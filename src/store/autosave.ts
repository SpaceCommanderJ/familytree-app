import { treeFromText, treeToText } from '../lib/fileIO';
import type { TreeFile } from '../model/types';

const KEY = 'family-tree';
/** An autosave that couldn't be read is moved here rather than overwritten, so it could still be rescued. */
const DAMAGED_KEY = 'family-tree-damaged';
const DELAY_MS = 300;

export type Autosave = { status: 'ok'; tree: TreeFile } | { status: 'none' } | { status: 'damaged' };

export function loadAutosave(): Autosave {
  let text: string | null = null;
  try {
    text = localStorage.getItem(KEY);
    if (text === null) return { status: 'none' };
    return { status: 'ok', tree: treeFromText(text) };
  } catch {
    if (text === null) return { status: 'none' }; // storage is turned off
    try {
      localStorage.setItem(DAMAGED_KEY, text);
    } catch {
      // No room for a copy. The original stays until the next autosave.
    }
    return { status: 'damaged' };
  }
}

interface Source {
  getTree: () => TreeFile;
  subscribe: (listener: () => void) => void;
  /** Called when this tree was changed in another tab. */
  onOtherTab: (tree: TreeFile) => void;
  /** Called with false when saving starts to fail, and true when it works again. */
  onWorking: (working: boolean) => void;
}

export function startAutosave({ getTree, subscribe, onOtherTab, onWorking }: Source): void {
  let saved = getTree();
  let working = true;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const save = () => {
    clearTimeout(timer);
    const tree = getTree();
    if (tree === saved) return;
    let worked = true;
    try {
      localStorage.setItem(KEY, treeToText(tree));
      saved = tree;
    } catch {
      worked = false; // usually because the browser's storage is full
    }
    if (worked !== working) onWorking(worked);
    working = worked;
  };

  subscribe(() => {
    if (getTree() === saved) return;
    clearTimeout(timer);
    timer = setTimeout(save, DELAY_MS);
  });

  // Don't lose the last moment of work when the page is closed or refreshed.
  window.addEventListener('pagehide', save);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') save();
  });

  // Keep two open tabs the same, so an old tab can't overwrite newer work.
  window.addEventListener('storage', (event) => {
    if (event.key !== KEY || event.newValue === null) return;
    try {
      const tree = treeFromText(event.newValue);
      saved = tree;
      onOtherTab(tree);
    } catch {
      // Ignore anything unreadable and keep what this tab has.
    }
  });
}
