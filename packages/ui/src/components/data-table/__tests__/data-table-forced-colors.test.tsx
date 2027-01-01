// High contrast (#51, plan 12.3; spec §11.6): under `forced-colors: active` the browser drops box shadows, so a focus ring
// drawn as a ring alone would vanish. Wherever the grid, or a kit primitive it puts focus on, hides the outline for a
// ring, it keeps `focus-visible:outline-hidden`: a transparent outline the system paints in its own colour.
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";

import { describe, expect, it } from "vite-plus/test";

const SOURCE = join(import.meta.dirname, "..", "..", "..");

/** The folders whose source the grid owns, and the kit primitives it puts focus on. */
const GRID_SOURCES: readonly string[] = [
  "components/data-table",
  "components/spreadsheet",
  "components/data-table-cells",
  "internal/data-grid",
  "internal/data-table",
  "components/button.tsx",
  "components/toggle.tsx",
];

/** The source files at `path` (a folder or a file), tests and benchmarks left out. */
function sourceFiles(path: string): readonly string[] {
  if (/\.tsx?$/u.test(path)) {
    return [path];
  }
  return readdirSync(path, { withFileTypes: true }).flatMap((entry): readonly string[] => {
    const child = join(path, entry.name);
    if (entry.isDirectory()) {
      return entry.name === "__tests__" ? [] : sourceFiles(child);
    }
    return /\.tsx?$/u.test(entry.name) && !entry.name.includes(".bench.") ? [child] : [];
  });
}

/** The class lists of every string literal in the grid's source, each with the file it is in. */
function classLists(): readonly { readonly file: string; readonly tokens: readonly string[] }[] {
  return GRID_SOURCES.flatMap((path) =>
    sourceFiles(join(SOURCE, path)).flatMap((file) =>
      (readFileSync(file, "utf8").match(/"[^"\n]*"|`[^`]*`/gu) ?? []).map((literal) => ({
        file: relative(SOURCE, file),
        tokens: literal.slice(1, -1).split(/\s+/u),
      })),
    ),
  );
}

/** The files whose class lists have `token` without a companion that `keeps` accepts. */
function missing(token: string, keeps: (other: string) => boolean): readonly string[] {
  return classLists().flatMap(({ file, tokens }) => (tokens.includes(token) && !tokens.some(keeps) ? [file] : []));
}

describe("the focus ring under forced colours", () => {
  it("keeps an outline wherever the ring is a shadow", () => {
    expect(
      missing("outline-none", (other) => other === "focus-visible:outline-hidden" || /^focus-visible:outline-\d/u.test(other)),
    ).toStrictEqual([]);
    expect(missing("focus-visible:outline-none", () => false)).toStrictEqual([]);
  });
});
