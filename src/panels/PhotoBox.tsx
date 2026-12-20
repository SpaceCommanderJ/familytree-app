import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import {
  adjustCrop,
  followFingers,
  FRAME_SIZE,
  MAX_ZOOM,
  sliderFromZoom,
  squareOf,
  startingCrop,
  zoomFromSlider,
  type Crop,
  type Size,
} from '../model/crop';
import type { Point } from '../model/types';
import { Modal } from './Modal';

const ARROWS: Record<string, Point> = {
  ArrowLeft: { x: -10, y: 0 },
  ArrowRight: { x: 10, y: 0 },
  ArrowUp: { x: 0, y: -10 },
  ArrowDown: { x: 0, y: 10 },
};
const MIDDLE: Point = { x: 0, y: 0 };

interface Props {
  name: string;
  picture: Size;
  /** Where the browser can load the picture from. */
  url: string;
  onUse: (crop: Crop) => void;
  onClose: () => void;
}

/** Chooses which part of a picture goes in someone's bubble. */
export function PhotoBox({ name, picture, url, onUse, onClose }: Props) {
  const [crop, setCrop] = useState(() => startingCrop(picture));
  const area = useRef<HTMLDivElement>(null);
  /** Where the mouse button or each finger is being held down. */
  const held = useRef(new Map<number, Point>());

  const fromMiddle = ({ clientX, clientY }: { clientX: number; clientY: number }): Point => {
    const { left, top, width, height } = area.current!.getBoundingClientRect();
    return { x: clientX - left - width / 2, y: clientY - top - height / 2 };
  };

  // React can't stop the page from scrolling or zooming along with the wheel, so this listens directly.
  useEffect(() => {
    const box = area.current!;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      const spot = fromMiddle(event);
      const distance = event.deltaY * (event.deltaMode === WheelEvent.DOM_DELTA_LINE ? 33 : 1);
      // Pinching on a touchpad arrives as small wheel movements with Ctrl.
      const factor = Math.exp(-distance * (event.ctrlKey ? 0.01 : 0.002));
      setCrop((old) => adjustCrop(picture, old, spot, spot, old.zoom * factor));
    };
    box.addEventListener('wheel', onWheel, { passive: false });
    return () => box.removeEventListener('wheel', onWheel);
  }, [picture]);

  const onPointerDown = (event: PointerEvent) => {
    if (event.button !== 0) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    held.current.set(event.pointerId, fromMiddle(event));
  };

  const onPointerMove = (event: PointerEvent) => {
    if (!held.current.has(event.pointerId)) return;
    const before = [...held.current.values()];
    held.current.set(event.pointerId, fromMiddle(event));
    const after = [...held.current.values()];
    setCrop((old) => followFingers(picture, old, before, after));
  };

  const letGo = (event: PointerEvent) => held.current.delete(event.pointerId);

  const onKeyDown = (event: KeyboardEvent) => {
    const step = ARROWS[event.key];
    if (!step) return;
    event.preventDefault();
    setCrop((old) => adjustCrop(picture, old, MIDDLE, step));
  };

  const { x, y, side } = squareOf(picture, crop);
  const scale = FRAME_SIZE / side;
  const offset = { x: -x * scale - FRAME_SIZE / 2, y: -y * scale - FRAME_SIZE / 2 };

  return (
    <Modal titleId="photo-title" onClose={onClose}>
      <h2 id="photo-title">Choose the photo for {name}</h2>
      <div
        ref={area}
        className="crop-area"
        role="application"
        aria-label="Picture. Use the arrow keys to move it."
        tabIndex={0}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={letGo}
        onPointerCancel={letGo}
        onKeyDown={onKeyDown}
      >
        <img
          src={url}
          alt=""
          draggable={false}
          width={picture.width}
          height={picture.height}
          style={{ transform: `translate(${offset.x}px, ${offset.y}px) scale(${scale})` }}
        />
        <div className="crop-frame" style={{ width: FRAME_SIZE, height: FRAME_SIZE }} />
      </div>
      <p className="modal-note">Drag the picture to move it.</p>
      <label className="crop-zoom">
        Zoom
        <input
          type="range"
          min={0}
          max={100}
          value={sliderFromZoom(crop.zoom)}
          aria-valuetext={`${crop.zoom.toFixed(1)} of ${MAX_ZOOM} times`}
          onChange={(event) => {
            const zoom = zoomFromSlider(Number(event.target.value));
            setCrop((old) => adjustCrop(picture, old, MIDDLE, MIDDLE, zoom));
          }}
        />
      </label>
      <div className="row centered">
        <button type="button" className="button" onClick={onClose}>
          Cancel
        </button>
        <button type="button" className="button primary" onClick={() => onUse(crop)}>
          Use photo
        </button>
      </div>
    </Modal>
  );
}
