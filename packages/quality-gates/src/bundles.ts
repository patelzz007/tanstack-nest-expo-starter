// `pnpm budgets` (#51, answer 47): measures built bundles against the data grid's budgets and prints a warning for
// each component over budget and each lazy-only library found in a main bundle. Budgets warn; they never fail a build,
// so this always exits 0. The chunk graph comes from the minified ES modules themselves: static `import`/`from`
// specifiers, dynamic `import()` calls and `new URL(…)` worker references.

import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { gzipSync } from "node:zlib";

import {
  BUNDLE_BUDGETS,
  BUNDLE_TARGETS,
  LAZY_ONLY,
  type BundleBudget,
  type BundleTarget,
  type LazyOnly,
} from "./bundle-budgets.ts";

/** The chunks of one build: file name → source. */
export type Chunks = ReadonlyMap<string, string>;

/** `import"./a.js"`, `import{x}from"./a.js"`, `export*from"./a.js"`. */
const STATIC_IMPORT = /(?:\bfrom|\bimport)\s*["'`]\.\/([^"'`]+\.js)["'`]/g;
/** `import("./a.js")`. */
const DYNAMIC_IMPORT = /\bimport\(\s*["'`]\.\/([^"'`]+\.js)["'`]\s*\)/g;
/** `new Worker(new URL("/assets/a.js", import.meta.url))`. */
const WORKER_URL = /\bnew URL\(\s*["'`](?:\.\/|\/assets\/)([^"'`]+\.js)["'`]/g;
/** The first `/assets/<entry>.js` a page's HTML or manifest names. */
const ENTRY = /\/assets\/(?<file>[^"'`\s]+\.js)/;
/** A content hash after a chunk's name: `probe-xlsx-Cksxu8hJ.js`. */
const HASHED = /^-[\w-]{8}\.js$/;

/** The file names a pattern's one capture group finds in `source`. */
function references(source: string, pattern: RegExp): string[] {
  return [...source.matchAll(pattern)].flatMap((match: RegExpExecArray): string[] => match.slice(1, 2));
}

/** Every chunk `starts` imports statically, the starts included. A chunk not in the build is left out. */
export function staticClosure(starts: readonly string[], chunks: Chunks): Set<string> {
  const seen = new Set<string>();
  const pending = [...starts];
  for (let file = pending.pop(); file !== undefined; file = pending.pop()) {
    const source = chunks.get(file);
    if (source === undefined || seen.has(file)) continue;
    seen.add(file);
    pending.push(...references(source, STATIC_IMPORT));
  }
  return seen;
}

/** The chunks that `files` reference with `pattern`, without repeats. */
function referencedBy(files: ReadonlySet<string>, chunks: Chunks, pattern: RegExp): string[] {
  const sources = [...chunks].filter(([file]: [string, string]): boolean => files.has(file));
  return [...new Set(sources.flatMap(([, source]: [string, string]): string[] => references(source, pattern)))];
}

/** The gzip size of each file, added up: what a browser downloads for them. */
export function gzipBytes(files: ReadonlySet<string>, chunks: Chunks): number {
  return [...files].reduce(
    (total: number, file: string): number => total + gzipSync(chunks.get(file) ?? "", { level: 9 }).length,
    0,
  );
}

/** The chunk named `name` before its hash, if the build has one. */
export function findChunk(name: string, chunks: Chunks): string | undefined {
  return [...chunks.keys()].find((file: string): boolean => file.startsWith(name) && HASHED.test(file.slice(name.length)));
}

/** The files of `files` that `except` does not have. */
function without(files: ReadonlySet<string>, except: ReadonlySet<string>): Set<string> {
  return new Set([...files].filter((file: string): boolean => !except.has(file)));
}

/** What a budget's part of a chunk is made of, given the main bundle: the files it adds, by the part's meaning. */
export function partFiles(chunk: string, part: BundleBudget["part"], main: ReadonlySet<string>, chunks: Chunks): Set<string> {
  const own = without(staticClosure([chunk], chunks), main);
  if (part === "static") return own;
  if (part === "worker") return staticClosure(referencedBy(own, chunks, WORKER_URL), chunks);
  return without(staticClosure(referencedBy(own, chunks, DYNAMIC_IMPORT), chunks), new Set([...main, ...own]));
}

/** The entry chunk a page's HTML or manifest names, or `undefined` when the file or the name is missing. */
export function entryChunk(root: string, target: BundleTarget): string | undefined {
  const dir = join(root, target.entryFile.dir);
  if (!existsSync(dir)) return undefined;
  const file = readdirSync(dir).find((name: string): boolean => name.startsWith(target.entryFile.prefix));
  return file === undefined ? undefined : ENTRY.exec(readFileSync(join(dir, file), "utf8"))?.groups?.["file"];
}

/** The JavaScript chunks in a folder. */
export function readChunks(dir: string): Chunks {
  return new Map(
    readdirSync(dir)
      .filter((file: string): boolean => file.endsWith(".js"))
      .map((file: string): [string, string] => [file, readFileSync(join(dir, file), "utf8")]),
  );
}

/** Bytes as kB with one decimal, as Vite prints them. */
export function kilobytes(bytes: number): string {
  return `${(bytes / 1000).toFixed(1)} kB`;
}

/** What one target's check found. */
export interface TargetReport {
  readonly lines: readonly string[];
  readonly warnings: number;
}

/** Where a lazy-only library is in a build: the main bundle, lazy chunks only, or nowhere. */
function lazyOnlyLine(
  target: string,
  library: LazyOnly,
  main: ReadonlySet<string>,
  chunks: Chunks,
): { line: string; warning: boolean } {
  const holders = [...chunks]
    .filter(([, source]: [string, string]): boolean => source.includes(library.marker))
    .map(([file]: [string, string]): string => file);
  const inMain = holders.filter((file: string): boolean => main.has(file));
  if (inMain.length > 0) {
    return {
      line: `WARNING: ${library.name} is in ${target}'s main bundle (${inMain.join(", ")}); load it with import().`,
      warning: true,
    };
  }
  const where = holders.length === 0 ? "not in the build" : `lazy only (${holders.join(", ")})`;
  return { line: `${library.name}: ${where}.`, warning: false };
}

/** One budget's line: its measured size against its budget. */
function budgetLine(budget: BundleBudget, main: ReadonlySet<string>, chunks: Chunks): { line: string; warning: boolean } {
  const chunk = findChunk(budget.chunk, chunks);
  if (chunk === undefined) return { line: `WARNING: ${budget.component}: no ${budget.chunk} chunk in the build.`, warning: true };
  const size = gzipBytes(partFiles(chunk, budget.part, main, chunks), chunks);
  const measured = `${budget.component}: ${kilobytes(size)} gzip (budget ${kilobytes(budget.gzipBytes)})`;
  return size > budget.gzipBytes
    ? { line: `WARNING: ${measured}, over by ${kilobytes(size - budget.gzipBytes)}.`, warning: true }
    : { line: `${measured}.`, warning: false };
}

/** Checks one built target: its main bundle's size, the lazy-only libraries and, for the probe, the budgets. */
export function checkTarget(
  root: string,
  target: BundleTarget,
  componentBudgets: readonly BundleBudget[] = BUNDLE_BUDGETS,
  lazyOnly: readonly LazyOnly[] = LAZY_ONLY,
): TargetReport {
  const assets = join(root, target.assets);
  const entry = entryChunk(root, target);
  if (!existsSync(assets) || entry === undefined) {
    return { lines: [`WARNING: ${target.name} is not built (${target.assets}); build it to measure it.`], warnings: 1 };
  }
  const chunks = readChunks(assets);
  const main = staticClosure([entry], chunks);
  const checks = [
    ...lazyOnly.map((library: LazyOnly) => lazyOnlyLine(target.name, library, main, chunks)),
    ...(target.budgets ? componentBudgets.map((budget: BundleBudget) => budgetLine(budget, main, chunks)) : []),
  ];
  return {
    lines: [
      `${target.name}: main bundle ${kilobytes(gzipBytes(main, chunks))} gzip in ${String(main.size)} chunk(s).`,
      ...checks.map(({ line }): string => `  ${line}`),
    ],
    warnings: checks.filter(({ warning }): boolean => warning).length,
  };
}

/** `pnpm budgets`: prints every target's report and how many warnings there were. Always returns 0. */
export function budgets(root: string, log: (line: string) => void, targets: readonly BundleTarget[] = BUNDLE_TARGETS): number {
  const reports = targets.map((target: BundleTarget): TargetReport => checkTarget(root, target));
  reports.forEach(({ lines }: TargetReport): void => lines.forEach((line: string): void => log(line)));
  const warnings = reports.reduce((total: number, { warnings: count }: TargetReport): number => total + count, 0);
  log(
    warnings === 0
      ? "budgets: every component is within its budget, and no lazy-only library is in a main bundle."
      : `budgets: ${String(warnings)} warning(s). Budgets warn and never fail the build (#51, answer 47).`,
  );
  return 0;
}
