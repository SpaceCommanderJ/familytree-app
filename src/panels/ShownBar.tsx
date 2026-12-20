import { describeShown } from '../model/visibility';
import { useTreeStore } from '../store/treeStore';

/** Sits on the canvas while anyone is hidden, so nobody seems to have gone missing. */
export function ShownBar() {
  const family = useTreeStore((state) => state.tree.family);
  const visibility = useTreeStore((state) => state.visibility);
  const { goBack, showEveryone } = useTreeStore.getState();
  const text = describeShown(visibility, family);
  if (!text) return null;
  return (
    <div className="shown-bar">
      <span role="status">{text}</span>
      <button type="button" className="button" onClick={goBack}>
        Back
      </button>
      <button type="button" className="button" onClick={showEveryone}>
        Show everyone
      </button>
    </div>
  );
}
