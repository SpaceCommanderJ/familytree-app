import type { Point } from './types';

export interface Size {
  width: number;
  height: number;
}

/** Which part of a picture to keep: a square around `middle`, which is measured in the picture's own pixels. */
export interface Crop {
  middle: Point;
  /** 1 keeps as much of the picture as possible. At 2, the square is half as wide. */
  zoom: number;
}

/** Enough for one face in a big group photo. */
export const MAX_ZOOM = 10;
/** How wide the circle is on screen. It shows exactly what is kept. */
export const FRAME_SIZE = 260;

const between = (low: number, value: number, high: number) => Math.min(high, Math.max(low, value));

/** The middle of the picture, zoomed out as far as possible. */
export const startingCrop = ({ width, height }: Size): Crop => ({ middle: { x: width / 2, y: height / 2 }, zoom: 1 });

/** The square to keep, in the picture's own pixels. */
export function squareOf({ width, height }: Size, { middle, zoom }: Crop): Point & { side: number } {
  const side = Math.min(width, height) / zoom;
  return { x: middle.x - side / 2, y: middle.y - side / 2, side };
}

/**
 * Zooms and moves the picture together: whatever was at `from` ends up at `to`. Both are measured on screen, from the
 * middle of the circle. Stops where the circle would no longer be filled.
 */
export function adjustCrop(picture: Size, crop: Crop, from: Point, to: Point, zoom = crop.zoom): Crop {
  const nextZoom = between(1, zoom, MAX_ZOOM);
  const oldScale = squareOf(picture, crop).side / FRAME_SIZE;
  const { side } = squareOf(picture, { ...crop, zoom: nextZoom });
  const scale = side / FRAME_SIZE;
  const x = crop.middle.x + from.x * oldScale - to.x * scale;
  const y = crop.middle.y + from.y * oldScale - to.y * scale;
  return {
    middle: {
      x: between(side / 2, x, picture.width - side / 2),
      y: between(side / 2, y, picture.height - side / 2),
    },
    zoom: nextZoom,
  };
}

/** Follows one finger or the mouse, or two fingers that pinch. */
export function followFingers(picture: Size, crop: Crop, before: Point[], after: Point[]): Crop {
  const [a, b] = before;
  const [c, d] = after;
  if (!a || !c) return crop;
  if (!b || !d) return adjustCrop(picture, crop, a, c);
  const halfway = (p: Point, q: Point): Point => ({ x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 });
  const apart = (p: Point, q: Point) => Math.max(1, Math.hypot(p.x - q.x, p.y - q.y));
  return adjustCrop(picture, crop, halfway(a, b), halfway(c, d), (crop.zoom * apart(c, d)) / apart(a, b));
}

/** The slider goes from 0 to 100. Each step zooms by the same proportion, so it feels even from end to end. */
export const zoomFromSlider = (value: number): number => MAX_ZOOM ** (value / 100);
export const sliderFromZoom = (zoom: number): number => Math.round((Math.log(zoom) / Math.log(MAX_ZOOM)) * 100);
