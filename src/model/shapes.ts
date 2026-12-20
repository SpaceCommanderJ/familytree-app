import { AVATAR_CENTER, defaultGroupBox, isInCircle, isInRectangle } from './layout';
import { isInOutline, outlineAround, type Outline } from './outline';
import type { Box, Group, Point } from './types';

/** What a group looks like on the canvas right now. */
export type DrawnShape =
  | { kind: 'oval' | 'rectangle'; box: Box }
  | { kind: 'snug'; outline: Outline };

/** Works out a group's shape from its saved box and where its members are. A snug outline needs somebody to follow. */
export function drawnShape(group: Group, box: Box, members: Point[]): DrawnShape {
  if (group.shape !== 'snug') return { kind: group.shape ?? 'oval', box };
  if (members.length > 0) return { kind: 'snug', outline: outlineAround(members) };
  return { kind: 'oval', box: defaultGroupBox({ x: box.x + box.width / 2, y: box.y + box.height / 2 }) };
}

/** Where the name tag is attached. */
export function topOfShape(shape: DrawnShape): Point {
  return shape.kind === 'snug' ? shape.outline.top : { x: shape.box.x + shape.box.width / 2, y: shape.box.y };
}

/** Whether the middle of the photo of someone at `position` is inside the shape. */
export function isInShape(shape: DrawnShape, position: Point): boolean {
  if (shape.kind === 'snug') {
    return isInOutline(shape.outline, { x: position.x + AVATAR_CENTER.x, y: position.y + AVATAR_CENTER.y });
  }
  return shape.kind === 'rectangle' ? isInRectangle(shape.box, position) : isInCircle(shape.box, position);
}
