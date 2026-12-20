import { expect, it } from 'vitest';
import sample from '../data/sampleFamily.json';
import { TreeFileError, parseTreeFile } from '../model/validate';
import { fileNameFor, treeFromText, treeToText } from './fileIO';

it('a saved tree opens exactly as it was', () => {
  const tree = parseTreeFile(sample);
  expect(treeFromText(treeToText(tree))).toEqual(tree);
});

it.each(['', 'not json', '{"a":', '42', '{"name":"other app"}'])('gives a friendly error for %j', (text) => {
  expect(() => treeFromText(text)).toThrow(TreeFileError);
});

it('names files by local date', () => {
  expect(fileNameFor(new Date(2026, 0, 5, 23, 59))).toBe('family-tree-2026-01-05.json');
});
