// @vitest-environment node
// Reduced motion (#51, plan 12.3; spec §11.6): `prefers-reduced-motion` turns off every animation the grid adds. Every
// motion utility in the grid's own source (the DataTable, the Spreadsheet, the cell renderers and the grid engine) is
// either behind `motion-safe:` or reset by a `motion-reduce:` utility on the same element, so the rule holds in every
// state, drawn or not. The kit's own primitives (Button, Popover, Dialog) are outside this rule: they are not the grid's.
// The row motion (components/data-table/motion) plays Web Animations, which no class guards: only that module may start
// one, and it asks for reduced motion before every change. The grid's CSS animations stop under reduced motion too.
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";

import { describe, expect, it } from "vite-plus/test";

const SOURCE = join(import.meta.dirname, "..", "..", "..");

/** The folders whose source the grid owns. */
const GRID_FOLDERS: readonly string[] = [
  "components/data-table",
  "components/spreadsheet",
  "components/data-table-cells",
  "internal/data-grid",
];

/** A utility that animates: a transition, an animation, a duration or smooth scrolling. */
const MOTION = /^(?:transition(?:-[a-z]+)?|animate-[a-z-]+|scroll-smooth|duration-\d+)!?$/u;

/** A utility that stops one. */
const STILL = /^(?:transition-none|animate-none)!?$/u;

/** The source files under `folder`, tests and benchmarks left out. */
function sourceFiles(folder: string): readonly string[] {
  return readdirSync(folder, { withFileTypes: true }).flatMap((entry): readonly string[] => {
    const path = join(folder, entry.name);
    if (entry.isDirectory()) {
      return entry.name === "__tests__" ? [] : sourceFiles(path);
    }
    return /\.tsx?$/u.test(entry.name) && !entry.name.includes(".bench.") ? [path] : [];
  });
}

/** Whether a class list stops its motion when the reader asks for less. */
function resetsMotion(tokens: readonly string[]): boolean {
  return tokens.some((token) => token.startsWith("motion-reduce:") && STILL.test(token.split(":").at(-1) ?? ""));
}

/** The motion utilities in `text`'s string literals that reduced motion would leave running. */
function unguardedMotion(text: string): readonly string[] {
  return (text.match(/"[^"\n]*"|`[^`]*`/gu) ?? []).flatMap((literal): readonly string[] => {
    const tokens = literal.slice(1, -1).split(/\s+/u);
    return tokens.filter((token) => {
      const variants = token.split(":");
      const utility = variants.at(-1) ?? "";
      return MOTION.test(utility) && !STILL.test(utility) && !variants.includes("motion-safe") && !resetsMotion(tokens);
    });
  });
}

describe("reduced motion", () => {
  it("tells a guarded utility from an unguarded one", () => {
    expect(unguardedMotion(`className="motion-safe:transition-transform rotate-90"`)).toStrictEqual([]);
    expect(unguardedMotion(`className="transition motion-reduce:transition-none!"`)).toStrictEqual([]);
    expect(unguardedMotion(`className="transition-none animate-none"`)).toStrictEqual([]);
    expect(unguardedMotion("cn(`hover:transition-colors duration-200`)")).toStrictEqual([
      "hover:transition-colors",
      "duration-200",
    ]);
    expect(unguardedMotion(`"animate-spin" "motion-reduce:opacity-50 scroll-smooth"`)).toStrictEqual([
      "animate-spin",
      "scroll-smooth",
    ]);
  });

  it("starts Web Animations only in the row motion and an edited row's flash, which hold still under reduced motion", () => {
    const animating = GRID_FOLDERS.flatMap((folder) =>
      sourceFiles(join(SOURCE, folder)).filter((file) => /\.animate\(/u.test(readFileSync(file, "utf8"))),
    ).map((file) => relative(SOURCE, file));
    const allowed = [
      join("components", "data-table", "editing", "data-table-edited-row.tsx"),
      join("components", "data-table", "motion", "use-row-motion.ts"),
    ];
    expect(animating.toSorted()).toStrictEqual(allowed);
    for (const file of allowed) expect(readFileSync(join(SOURCE, file), "utf8")).toContain("prefersReducedMotion()");
  });

  it("stops the DataTable's CSS animations under reduced motion", () => {
    const css = readFileSync(join(SOURCE, "styles", "components.css"), "utf8");
    const reduced = css.match(/@media \(prefers-reduced-motion: reduce\) \{[^@]*/gu) ?? [];
    for (const animated of ["data-table-refresh-bar", "skeleton-bone"]) {
      expect(reduced.some((block) => new RegExp(`\\.${animated} \\{[^}]*animation: none`, "u").test(block))).toBe(true);
    }
  });

  it("leaves no animation of the grid's running", () => {
    const found = GRID_FOLDERS.flatMap((folder) =>
      sourceFiles(join(SOURCE, folder)).flatMap((file) =>
        unguardedMotion(readFileSync(file, "utf8")).map((token) => `${relative(SOURCE, file)}: ${token}`),
      ),
    );
    expect(found).toStrictEqual([]);
  });
});
