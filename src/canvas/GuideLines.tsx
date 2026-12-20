import { useViewport, ViewportPortal } from '@xyflow/react';
import { AVATAR_CENTER, AVATAR_RADIUS } from '../model/layout';
import type { Guide } from '../model/snapping';

/** Thin lines through the photos that someone has just lined up with. */
export function GuideLines({ guides }: { guides: Guide[] }) {
  const { zoom } = useViewport();
  if (guides.length === 0) return null;
  return (
    <ViewportPortal>
      <svg className="guide-lines" aria-hidden="true">
        {guides.map(({ from, to }, i) => {
          const length = Math.hypot(to.x - from.x, to.y - from.y) || 1;
          // Far enough to come out on the other side of both photos.
          const dx = ((to.x - from.x) / length) * (AVATAR_RADIUS + 16);
          const dy = ((to.y - from.y) / length) * (AVATAR_RADIUS + 16);
          return (
            <line
              key={i}
              x1={from.x + AVATAR_CENTER.x - dx}
              y1={from.y + AVATAR_CENTER.y - dy}
              x2={to.x + AVATAR_CENTER.x + dx}
              y2={to.y + AVATAR_CENTER.y + dy}
              strokeWidth={2 / zoom}
            />
          );
        })}
      </svg>
    </ViewportPortal>
  );
}
