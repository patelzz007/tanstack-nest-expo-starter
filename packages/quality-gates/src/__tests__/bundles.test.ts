import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { gzipSync } from "node:zlib";

import { afterEach, beforeEach, describe, expect, it } from "vite-plus/test";

import { BUNDLE_BUDGETS, BUNDLE_TARGETS, LAZY_ONLY, type BundleBudget, type BundleTarget } from "../bundle-budgets.ts";
import {
  budgets,
  checkTarget,
  entryChunk,
  findChunk,
  gzipBytes,
  kilobytes,
  partFiles,
  readChunks,
  staticClosure,
  type Chunks,
} from "../bundles.ts";

/**
 * A minified build in the shapes Rolldown writes: the entry imports a runtime and loads two probes lazily; the xlsx probe
 * loads a library lazily; the worker probe starts a worker by URL, which loads its own copy of the library.
 */
const BUILD: Record<string, string> = {
  "index-AAAAAAAA.js":
    'import{n as e}from"./runtime-BBBBBBBB.js";const p={x:()=>import("./probe-xlsx-CCCCCCCC.js"),w:()=>import(`./probe-worker-DDDDDDDD.js`)};',
  "runtime-BBBBBBBB.js": "export const n=1;",
  "probe-xlsx-CCCCCCCC.js":
    'import"./index-AAAAAAAA.js";import{s}from"./shared-EEEEEEEE.js";export const w=()=>import("./lib.min-FFFFFFFF.js");',
  "shared-EEEEEEEE.js": "export const s=2;",
  "lib.min-FFFFFFFF.js": 'import"./lib-dep-GGGGGGGG.js";export default "xl/workbook.xml";',
  "lib-dep-GGGGGGGG.js": "export const d=3;",
  "probe-worker-DDDDDDDD.js":
    "export const start=()=>new Worker(new URL(`/assets/worker-entry-HHHHHHHH.js`,``+import.meta.url));",
  "worker-entry-HHHHHHHH.js": 'import"./worker-dep-IIIIIIII.js";const r=()=>import(`./lib.min-JJJJJJJJ.js`);',
  "worker-dep-IIIIIIII.js": "The file could not be parsed (",
  "lib.min-JJJJJJJJ.js": "xl/workbook.xml",
};
const chunks: Chunks = new Map(Object.entries(BUILD));
const gz = (...files: string[]): number =>
  files.reduce((total, file) => total + gzipSync(chunks.get(file) ?? "", { level: 9 }).length, 0);

const PROBE: BundleTarget = {
  name: "probe",
  assets: "probe/assets",
  entryFile: { dir: "probe", prefix: "index.html" },
  budgets: true,
};
const APP: BundleTarget = {
  name: "app",
  assets: "app/client/assets",
  entryFile: { dir: "app/server/assets", prefix: "_manifest" },
  budgets: false,
};

let root: string;

/** Writes the build's chunks to `assets` under the root, and the page that names its entry. */
function writeBuild(assets: string, entryDir: string, entryFile: string, build: Record<string, string> = BUILD): void {
  mkdirSync(join(root, assets), { recursive: true });
  mkdirSync(join(root, entryDir), { recursive: true });
  Object.entries(build).forEach(([file, source]) => writeFileSync(join(root, assets, file), source));
  writeFileSync(join(root, assets, "style.css"), "body{}");
  writeFileSync(join(root, entryDir, entryFile), '<script type="module" src="/assets/index-AAAAAAAA.js"></script>');
}

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "budgets-"));
});

afterEach(() => rmSync(root, { recursive: true, force: true }));

describe("the chunk graph", () => {
  it("follows static imports and exports, not dynamic imports, and skips chunks the build does not have", () => {
    expect([...staticClosure(["probe-xlsx-CCCCCCCC.js"], chunks)].toSorted()).toEqual([
      "index-AAAAAAAA.js",
      "probe-xlsx-CCCCCCCC.js",
      "runtime-BBBBBBBB.js",
      "shared-EEEEEEEE.js",
    ]);
    expect([...staticClosure(["missing.js"], chunks)]).toEqual([]);
    expect([
      ...staticClosure(
        ["x.js"],
        new Map([
          ["x.js", 'export*from"./y.js";import"./x.js"'],
          ["y.js", ""],
        ]),
      ),
    ]).toEqual(["x.js", "y.js"]);
  });

  it("finds a chunk by its name before the hash, and only that name", () => {
    expect(findChunk("lib.min", chunks)).toBe("lib.min-FFFFFFFF.js");
    expect(findChunk("lib", chunks)).toBeUndefined();
    expect(findChunk("probe-pdf", chunks)).toBeUndefined();
  });

  it("measures a part: the chunk less the main bundle, what it loads lazily, or the worker it starts", () => {
    const main = staticClosure(["index-AAAAAAAA.js"], chunks);
    expect([...partFiles("probe-xlsx-CCCCCCCC.js", "static", main, chunks)].toSorted()).toEqual([
      "probe-xlsx-CCCCCCCC.js",
      "shared-EEEEEEEE.js",
    ]);
    expect([...partFiles("probe-xlsx-CCCCCCCC.js", "lazy", main, chunks)].toSorted()).toEqual([
      "lib-dep-GGGGGGGG.js",
      "lib.min-FFFFFFFF.js",
    ]);
    expect([...partFiles("probe-worker-DDDDDDDD.js", "worker", main, chunks)].toSorted()).toEqual([
      "worker-dep-IIIIIIII.js",
      "worker-entry-HHHHHHHH.js",
    ]);
  });

  it("adds up each file's gzip size, as a browser downloads them", () => {
    expect(gzipBytes(new Set(["runtime-BBBBBBBB.js", "shared-EEEEEEEE.js"]), chunks)).toBe(
      gz("runtime-BBBBBBBB.js", "shared-EEEEEEEE.js"),
    );
    expect(gzipBytes(new Set(["missing.js"]), chunks)).toBe(gzipSync("", { level: 9 }).length);
    expect(kilobytes(12_345)).toBe("12.3 kB");
  });
});

describe("entryChunk and readChunks", () => {
  it("reads the entry from the first file with the prefix, and only the JavaScript chunks", () => {
    writeBuild("probe/assets", "probe", "index.html");
    expect(entryChunk(root, PROBE)).toBe("index-AAAAAAAA.js");
    expect([...readChunks(join(root, "probe/assets")).keys()]).not.toContain("style.css");
  });

  it("has no entry when the folder, the file or the name is missing", () => {
    expect(entryChunk(root, PROBE)).toBeUndefined();
    mkdirSync(join(root, "probe"));
    expect(entryChunk(root, PROBE)).toBeUndefined();
    writeFileSync(join(root, "probe/index.html"), "<p>no script</p>");
    expect(entryChunk(root, PROBE)).toBeUndefined();
  });
});

describe("checkTarget", () => {
  const within: BundleBudget[] = [
    { component: "Adapter", chunk: "probe-xlsx", part: "static", gzipBytes: 1_000_000 },
    { component: "Library", chunk: "probe-xlsx", part: "lazy", gzipBytes: 1_000_000 },
    { component: "Worker", chunk: "probe-worker", part: "worker", gzipBytes: 1_000_000 },
  ];

  it("reports the main bundle, the lazy-only libraries and each budget, with no warning when all is well", () => {
    writeBuild("probe/assets", "probe", "index.html");
    const report = checkTarget(root, PROBE, within, LAZY_ONLY);

    expect(report.warnings).toBe(0);
    expect(report.lines).toEqual([
      `probe: main bundle ${kilobytes(gz("index-AAAAAAAA.js", "runtime-BBBBBBBB.js"))} gzip in 2 chunk(s).`,
      "  ExcelJS: lazy only (lib.min-FFFFFFFF.js, lib.min-JJJJJJJJ.js).",
      "  jsPDF: not in the build.",
      "  jspdf-autotable: not in the build.",
      "  the import worker: lazy only (worker-dep-IIIIIIII.js).",
      `  Adapter: ${kilobytes(gz("probe-xlsx-CCCCCCCC.js", "shared-EEEEEEEE.js"))} gzip (budget 1000.0 kB).`,
      `  Library: ${kilobytes(gz("lib.min-FFFFFFFF.js", "lib-dep-GGGGGGGG.js"))} gzip (budget 1000.0 kB).`,
      `  Worker: ${kilobytes(gz("worker-entry-HHHHHHHH.js", "worker-dep-IIIIIIII.js"))} gzip (budget 1000.0 kB).`,
    ]);
  });

  it("warns for a component over its budget and for a budget whose chunk the build lacks", () => {
    writeBuild("probe/assets", "probe", "index.html");
    const report = checkTarget(root, PROBE, [
      { component: "Tiny", chunk: "probe-xlsx", part: "static", gzipBytes: 1 },
      { component: "Gone", chunk: "probe-pdf", part: "static", gzipBytes: 1 },
    ]);
    const over = gz("probe-xlsx-CCCCCCCC.js", "shared-EEEEEEEE.js") - 1;

    expect(report.warnings).toBe(2);
    expect(report.lines.slice(-2)).toEqual([
      `  WARNING: Tiny: ${kilobytes(over + 1)} gzip (budget 0.0 kB), over by ${kilobytes(over)}.`,
      "  WARNING: Gone: no probe-pdf chunk in the build.",
    ]);
  });

  it("warns when a lazy-only library is in an app's main bundle, and applies no budgets to an app", () => {
    writeBuild("app/client/assets", "app/server/assets", "_manifest-x.js", {
      ...BUILD,
      "runtime-BBBBBBBB.js": 'export const n="jsPDF PubSub Error";',
    });
    const report = checkTarget(root, APP);

    expect(report.warnings).toBe(1);
    expect(report.lines).toContain("  WARNING: jsPDF is in app's main bundle (runtime-BBBBBBBB.js); load it with import().");
    expect(report.lines.some((line) => line.includes("budget"))).toBe(false);
  });

  it("warns that a target is not built", () => {
    expect(checkTarget(root, APP)).toEqual({
      lines: ["WARNING: app is not built (app/client/assets); build it to measure it."],
      warnings: 1,
    });
    mkdirSync(join(root, "app/server/assets"), { recursive: true });
    writeFileSync(join(root, "app/server/assets/_manifest.js"), 'src: "/assets/index-AAAAAAAA.js"');
    expect(checkTarget(root, APP).warnings).toBe(1);
  });
});

describe("budgets", () => {
  it("prints every report and says when nothing is wrong", () => {
    writeBuild("app/client/assets", "app/server/assets", "_manifest-x.js");
    const lines: string[] = [];
    expect(budgets(root, (line) => lines.push(line), [APP])).toBe(0);
    expect(lines.at(-1)).toBe("budgets: every component is within its budget, and no lazy-only library is in a main bundle.");
  });

  it("counts the warnings and still exits 0: budgets never fail a build", () => {
    const lines: string[] = [];
    expect(budgets(root, (line) => lines.push(line), [APP, PROBE])).toBe(0);
    expect(lines.at(-1)).toBe("budgets: 2 warning(s). Budgets warn and never fail the build (#51, answer 47).");
  });

  it("measures the probe and both apps by default, the probe against every component's budget", () => {
    const lines: string[] = [];
    expect(budgets(root, (line) => lines.push(line))).toBe(0);
    expect(lines).toHaveLength(BUNDLE_TARGETS.length + 1);
    expect(BUNDLE_TARGETS.filter((target) => target.budgets).map((target) => target.name)).toEqual(["bundle probe"]);
    expect(new Set(BUNDLE_BUDGETS.map((budget) => budget.component)).size).toBe(BUNDLE_BUDGETS.length);
  });
});
