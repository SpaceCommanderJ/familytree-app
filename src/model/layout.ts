import type { Box, Point } from './types';

/** Size of a bubble on the canvas. Keep in step with .person-node and .avatar in styles.css. */
export const PERSON_WIDTH = 160;
export const PERSON_HEIGHT = 205;
export const AVATAR_RADIUS = 62;
export const AVATAR_CENTER: Point = { x: PERSON_WIDTH / 2, y: AVATAR_RADIUS };

export const NEW_GROUP_SIZE = { width: 520, height: 440 };
export const MIN_GROUP_SIZE = 220;
/** How round the corners of a rectangle are. */
export const GROUP_CORNER = 48;
/** Space between the members and the edge of a rectangle that is fitted around them. */
const FIT_PADDING = 30;

export function defaultGroupBox(middle: Point): Box {
  const { width, height } = NEW_GROUP_SIZE;
  return { x: Math.round(middle.x - width / 2), y: Math.round(middle.y - height / 2), width, height };
}

/** Whether the middle of the photo of someone at `position` is inside the oval that fills `box`. */
export function isInCircle(box: Box, position: Point): boolean {
  const dx = (position.x + AVATAR_CENTER.x - (box.x + box.width / 2)) / (box.width / 2);
  const dy = (position.y + AVATAR_CENTER.y - (box.y + box.height / 2)) / (box.height / 2);
  return dx * dx + dy * dy <= 1;
}

/** Whether the middle of the photo of someone at `position` is inside the rounded rectangle that fills `box`. */
export function isInRectangle(box: Box, position: Point): boolean {
  const corner = Math.min(GROUP_CORNER, box.width / 2, box.height / 2);
  const dx = Math.abs(position.x + AVATAR_CENTER.x - (box.x + box.width / 2)) - (box.width / 2 - corner);
  const dy = Math.abs(position.y + AVATAR_CENTER.y - (box.y + box.height / 2)) - (box.height / 2 - corner);
  return Math.hypot(Math.max(dx, 0), Math.max(dy, 0)) <= corner;
}

/** A rectangle that fits closely around all these bubbles. Expects at least one. */
export function rectangleAround(positions: Point[]): Box {
  const x = Math.round(Math.min(...positions.map((p) => p.x)) - FIT_PADDING);
  const y = Math.round(Math.min(...positions.map((p) => p.y)) - FIT_PADDING);
  return {
    x,
    y,
    width: Math.round(Math.max(...positions.map((p) => p.x)) + PERSON_WIDTH + FIT_PADDING) - x,
    height: Math.round(Math.max(...positions.map((p) => p.y)) + PERSON_HEIGHT + FIT_PADDING) - y,
  };
}

/** The box of an oval that fully surrounds all these bubbles. Expects at least one. */
export function circleAround(positions: Point[]): Box {
  const left = Math.min(...positions.map((p) => p.x));
  const right = Math.max(...positions.map((p) => p.x)) + PERSON_WIDTH;
  const top = Math.min(...positions.map((p) => p.y));
  const bottom = Math.max(...positions.map((p) => p.y)) + PERSON_HEIGHT;
  // An oval through a rectangle's corners is √2 times as wide and as tall as the rectangle.
  const width = Math.round(Math.max(MIN_GROUP_SIZE, (right - left) * Math.SQRT2));
  const height = Math.round(Math.max(MIN_GROUP_SIZE, (bottom - top) * Math.SQRT2));
  return {
    x: Math.round((left + right - width) / 2),
    y: Math.round((top + bottom - height) / 2),
    width,
    height,
  };
}
