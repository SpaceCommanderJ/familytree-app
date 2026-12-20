import { create } from 'zustand';
import { viewFromText, type ViewSettings } from '../model/viewSettings';

const KEY = 'family-tree-view';

function load(): ViewSettings {
  try {
    return viewFromText(localStorage.getItem(KEY));
  } catch {
    return viewFromText(null); // storage is turned off
  }
}

/** Kept apart from the tree, so changing the view is never undone, saved to a file or mistaken for an edit. */
export const useViewStore = create<ViewSettings>()(load);

export function changeView(changes: Partial<ViewSettings>): void {
  useViewStore.setState(changes);
  try {
    localStorage.setItem(KEY, JSON.stringify(useViewStore.getState()));
  } catch {
    // The settings still work until the page is closed.
  }
}
