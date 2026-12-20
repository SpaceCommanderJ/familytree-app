import { generationsOf } from '../kinship/generations';
import type { FamilyData, Id } from '../model/types';
import type { ColorBy } from '../model/viewSettings';

const TINTS = ['#cfe0d6', '#d3deec', '#f0dccb', '#e2d6ea', '#efe3b8', '#cde3e6'];

/** For anyone the current choice says nothing about. */
export const NEUTRAL = '#e4e2de';
const FEMALE = '#dcc3ea';
const MALE = '#b5dfcd';
const GENERATIONS = ['#f3c79b', '#a6d6b4', '#a9c9ee', '#ecb0c6', '#efe08a', '#c6b3ea', '#97dada'];

/** The same person always gets the same color. */
function tintFor(id: Id): string {
  let sum = 0;
  for (const char of id) sum = (sum * 31 + char.codePointAt(0)!) % 9973;
  return TINTS[sum % TINTS.length]!;
}

/** Levels start at 1. Each has its own color, even in a family with more generations than the list above. */
export function generationColor(level: number): string {
  // Turning the color wheel by this angle never comes back to the same spot.
  return GENERATIONS[level - 1] ?? `hsl(${((level * 137.508) % 360).toFixed(1)}deg 60% 80%)`;
}

/** Everyone's colors. Only people in several groups have more than one. */
export function colorsFor(family: FamilyData, colorBy: ColorBy): Map<Id, string[]> {
  const generations = colorBy === 'generation' ? generationsOf(family) : null;
  const colorsOf = ({ id, gender }: FamilyData['people'][number]): string[] => {
    if (colorBy === 'gender') return [gender === 'female' ? FEMALE : gender === 'male' ? MALE : NEUTRAL];
    if (colorBy === 'group') {
      const colors = family.groups.filter((group) => group.memberIds.includes(id)).map((group) => group.color);
      return colors.length > 0 ? colors : [NEUTRAL];
    }
    if (colorBy === 'generation') {
      const level = generations?.get(id);
      return [level === undefined ? NEUTRAL : generationColor(level)];
    }
    return [tintFor(id)];
  };
  return new Map(family.people.map((person) => [person.id, colorsOf(person)]));
}

export interface ColorKey {
  id: string;
  label: string;
  color: string;
}

/** What the colors mean, for the legend. Empty when they mean nothing. */
export function colorKey(family: FamilyData, colorBy: ColorBy): ColorKey[] {
  if (colorBy === 'gender') {
    return [
      { id: 'female', label: 'Female', color: FEMALE },
      { id: 'male', label: 'Male', color: MALE },
      { id: 'none', label: 'Not set', color: NEUTRAL },
    ];
  }
  if (colorBy === 'group') {
    return [
      ...family.groups.map(({ id, name, color }) => ({ id, label: name, color })),
      { id: 'none', label: 'No group', color: NEUTRAL },
    ];
  }
  if (colorBy === 'generation') {
    const levels = [...new Set(generationsOf(family).values())].sort((a, b) => a - b);
    return [
      ...levels.map((level) => ({ id: `${level}`, label: `Generation ${level}`, color: generationColor(level) })),
      { id: 'none', label: 'Not connected', color: NEUTRAL },
    ];
  }
  return [];
}

/** A CSS background that shares a circle evenly between colors, like slices of a pie. */
export function slices(colors: string[]): string {
  if (colors.length === 1) return colors[0]!;
  const at = (i: number) => `${Math.round((i / colors.length) * 36000) / 100}deg`;
  // Starting at the bottom puts the first of two colors on the left.
  return `conic-gradient(from 180deg, ${colors.map((color, i) => `${color} ${at(i)} ${at(i + 1)}`).join(', ')})`;
}

/** How bright a hex color looks, from 0 to 1. */
function brightness(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const part = parseInt(hex.slice(i, i + 2), 16) / 255;
    return part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}

/** The contrast between two hex colors, from 1 to 21. */
export function contrast(a: string, b: string): number {
  const [dark, light] = [brightness(a), brightness(b)].sort((x, y) => x - y);
  return (light! + 0.05) / (dark! + 0.05);
}

const TEXT = '#3d4348';

/** A letter color that is easy to read on all of these. A file can hold any group color, even a very dark one. */
export function letterColor(colors: string[]): string {
  const hexes = colors.filter((color) => color.startsWith('#')); // the others are always light
  const worst = (letter: string) => Math.min(...hexes.map((color) => contrast(letter, color)));
  if (worst(TEXT) >= 4.5) return TEXT;
  return worst('#000000') >= worst('#ffffff') ? '#000000' : '#ffffff';
}
