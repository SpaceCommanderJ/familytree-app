import { useMemo } from 'react';
import { useTreeStore } from '../store/treeStore';
import { useViewStore } from '../store/viewStore';
import { LINE_STYLES, LineSample, type LineKey } from './lineStyles';
import { colorKey } from './personColors';

export function Legend() {
  const family = useTreeStore((state) => state.tree.family);
  const colorBy = useViewStore((view) => view.colorBy);
  const colors = useMemo(() => colorKey(family, colorBy), [family, colorBy]);
  return (
    <div className="legend">
      {colors.length > 0 && (
        <ul className="color-key" aria-label="What the bubble colors mean">
          {colors.map(({ id, label, color }) => (
            <li key={id}>
              <span className="color-chip" style={{ background: color }} />
              {label}
            </li>
          ))}
        </ul>
      )}
      <ul aria-label="What the lines mean">
        {(Object.keys(LINE_STYLES) as LineKey[]).map((line) => (
          <li key={line}>
            <LineSample line={line} />
            {LINE_STYLES[line].label}
          </li>
        ))}
      </ul>
    </div>
  );
}
