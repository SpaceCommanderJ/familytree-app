import type { TreeFile } from '../model/types';
import { parseTreeFile, TreeFileError } from '../model/validate';

/** e.g. family-tree-2026-12-18.json, using the local date */
export function fileNameFor(date: Date): string {
  const two = (n: number) => String(n).padStart(2, '0');
  return `family-tree-${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}.json`;
}

export function treeToText(tree: TreeFile): string {
  return JSON.stringify(tree, null, 2);
}

/** Throws a TreeFileError with a friendly message if the text isn't a usable tree. */
export function treeFromText(text: string): TreeFile {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new TreeFileError("This doesn't look like a family tree file.");
  }
  return parseTreeFile(data);
}

/** Saves the tree to the browser's Downloads folder and returns the file name. */
export function downloadTree(tree: TreeFile): string {
  const name = fileNameFor(new Date());
  const url = URL.createObjectURL(new Blob([treeToText(tree)], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return name;
}
