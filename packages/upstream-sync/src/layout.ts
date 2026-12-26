import { posix } from 'node:path';

import type { ItemFile } from './schemas.ts';

/** Import alias used only inside the scratch project, so the CLI cannot resolve a real package. */
export const SCRATCH_ALIAS = '@upstream-scratch/';
const PACKAGE_ALIAS = '@repo/ui/';

/** Where the shadcn CLI puts ReUI items and logos, and where this repository keeps them. */
const MOVES: [from: string, to: string][] = [
  ['components/reui/', 'components/'],
  ['components/ui/svgs/', 'components/svgs/'],
];

/** The folder for an item file that names no target of its own. */
const TYPE_FOLDERS = new Map<string, string>([
  ['registry:ui', 'components'],
  ['registry:component', 'components'],
  ['registry:hook', 'hooks'],
  ['registry:lib', 'lib'],
]);

const TYPE_SCRIPT_FILE = /\.tsx?$/;

/** Applies the folder moves to a path or to the import specifiers inside a file. */
export function flattenText(text: string): string {
  return MOVES.reduce((result, [from, to]) => result.replaceAll(from, to), text);
}

/** Turns CLI output into the form kept in this repository: package imports, flat folders. */
export function rewriteImports(code: string): string {
  return flattenText(code.replaceAll(SCRATCH_ALIAS, PACKAGE_ALIAS));
}

/** Whether a downloaded path stays inside the project it is written to. */
export function isSafePath(path: string): boolean {
  return !path.startsWith('/') && !path.startsWith('~') && !path.split(/[/\\]/).includes('..');
}

/**
 * The path under `src` where an item file ends up, or `undefined` for a file that is not vendored
 * source: an unsafe path, a type with no folder, or anything but TypeScript.
 */
export function vendoredPath(file: ItemFile): string | undefined {
  const folder = TYPE_FOLDERS.get(file.type);
  const target =
    file.target ?? (folder ? posix.join(folder, posix.basename(file.path)) : undefined);
  if (!target || !isSafePath(target) || !TYPE_SCRIPT_FILE.test(target)) return undefined;
  return flattenText(target);
}
