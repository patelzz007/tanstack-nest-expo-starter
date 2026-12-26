import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

/** Every file below a folder, as sorted `/`-separated relative paths. A missing folder is empty. */
export function listFiles(folder: string): string[] {
  if (!existsSync(folder)) return [];
  return readdirSync(folder, { recursive: true, encoding: 'utf8' })
    .filter((path) => statSync(join(folder, path)).isFile())
    .map((path) => path.replaceAll('\\', '/'))
    .toSorted();
}

/** Reads a text file, or `undefined` when there is none. */
export function readText(path: string): string | undefined {
  return existsSync(path) ? readFileSync(path, 'utf8') : undefined;
}

/** Writes a text file, creating its folders first. */
export function writeText(path: string, content: string): void {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, content);
}

/** Reads the named files below a folder, skipping the ones that do not exist. */
export function readFiles(folder: string, paths: string[]): Map<string, string> {
  const files = new Map<string, string>();
  for (const path of paths) {
    const content = readText(join(folder, path));
    if (content !== undefined) files.set(path, content);
  }
  return files;
}

/** Writes each entry below a folder. */
export function writeFiles(folder: string, files: Map<string, string>): void {
  for (const [path, content] of files) writeText(join(folder, path), content);
}
