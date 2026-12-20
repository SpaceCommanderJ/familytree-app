import { describe, expect, it } from 'vitest';
import sample from '../data/sampleFamily.json';
import { GROUP_COLORS } from '../model/groups';
import { parseTreeFile } from '../model/validate';
import type { ColorBy } from '../model/viewSettings';
import { colorKey, colorsFor, contrast, generationColor, letterColor, NEUTRAL, slices } from './personColors';

const { family } = parseTreeFile(sample);
const MODES: ColorBy[] = ['different', 'gender', 'group', 'generation'];

describe('colorsFor', () => {
  it('gives everyone a color of their own by default', () => {
    const colors = colorsFor(family, 'different');
    expect(colors).toEqual(colorsFor(structuredClone(family), 'different'));
    expect(new Set([...colors.values()].flat()).size).toBeGreaterThan(3);
  });

  it('colors by gender, with a color for not set', () => {
    const colors = colorsFor(family, 'gender');
    expect(colors.get('rose')).toEqual(colors.get('anna'));
    expect(colors.get('sam')).not.toEqual(colors.get('rose'));
    expect(colors.get('jo')).toEqual([NEUTRAL]);
  });

  it("uses the groups' own colors, and all of them for someone in several", () => {
    const colors = colorsFor(family, 'group');
    expect(colors.get('maya')).toEqual(['#a8c5b5', '#e3bfa5']);
    expect(colors.get('rose')).toEqual(['#a9bfd9']);
    expect(colors.get('tom')).toEqual([NEUTRAL]);
  });

  it('gives each generation one color, and strangers a neutral one', () => {
    const colors = colorsFor(family, 'generation');
    expect(colors.get('rose')).toEqual([generationColor(1)]);
    expect(colors.get('priya')).toEqual([generationColor(2)]);
    expect(colors.get('noah')).toEqual([generationColor(3)]);
    expect(colors.get('jo')).toEqual([NEUTRAL]);
  });
});

it('generationColor never repeats', () => {
  const colors = Array.from({ length: 40 }, (_, i) => generationColor(i + 1));
  expect(new Set([...colors, NEUTRAL]).size).toBe(41);
});

describe('colorKey', () => {
  it('explains every color in use', () => {
    for (const mode of MODES.slice(1)) {
      const explained = new Set(colorKey(family, mode).map(({ color }) => color));
      for (const color of [...colorsFor(family, mode).values()].flat()) expect(explained).toContain(color);
    }
    expect(colorKey(family, 'generation').map(({ label }) => label)).toEqual([
      'Generation 1',
      'Generation 2',
      'Generation 3',
      'Not connected',
    ]);
  });

  it('is empty when colors mean nothing', () => {
    expect(colorKey(family, 'different')).toEqual([]);
  });
});

it('slices splits a circle evenly', () => {
  expect(slices(['#111111'])).toBe('#111111');
  expect(slices(['#111111', '#222222'])).toBe('conic-gradient(from 180deg, #111111 0deg 180deg, #222222 180deg 360deg)');
  expect(slices(['#1', '#2', '#3'])).toContain('#2 120deg 240deg');
});

describe('letterColor', () => {
  it('is easy to read on every color the app offers', () => {
    const offered = [
      ...MODES.flatMap((mode) => [...colorsFor(family, mode).values()].flat()),
      ...GROUP_COLORS.map(({ value }) => value),
      ...[1, 2, 3, 4, 5, 6, 7].map(generationColor),
    ];
    for (const color of offered) expect(contrast(letterColor([color]), color), color).toBeGreaterThanOrEqual(4.5);
  });

  it('is easy to read on any color a file could hold', () => {
    for (const color of ['#000000', '#808080', '#ffffff', '#0000ff', '#ff0000', '#777777']) {
      expect(contrast(letterColor([color]), color), color).toBeGreaterThanOrEqual(4.5);
    }
  });
});
