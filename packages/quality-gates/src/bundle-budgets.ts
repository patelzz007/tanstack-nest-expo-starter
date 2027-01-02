// The data grid's bundle budgets (#51, Phase 0 answer 47): a gzip budget per component, measured on the bundle probe
// (packages/ui/test/bundle-probe), and the libraries that must only ever load lazily. `pnpm budgets` warns when a
// component is over its budget or a lazy library reaches a main bundle; it never fails the build.
// Each budget is a size measured on 2027-01-01 with room to grow; the comments say which, and PERFORMANCE.md records
// both.

/**
 * Which part of a probe chunk a budget measures: `static`, the chunk and what it imports statically, less the page's
 * main bundle; `lazy`, what that code loads with a dynamic `import()`; `worker`, the Web Worker it starts.
 */
export type BundlePart = "static" | "lazy" | "worker";

/** One component's budget. */
export interface BundleBudget {
  readonly component: string;
  /** The probe chunk's name, before its hash. */
  readonly chunk: string;
  readonly part: BundlePart;
  /** The budget, in gzip bytes. */
  readonly gzipBytes: number;
}

/** A library or module that must never be in a main bundle, and text only its code contains. */
export interface LazyOnly {
  readonly name: string;
  readonly marker: string;
}

/** A built page whose bundles `pnpm budgets` measures. */
export interface BundleTarget {
  readonly name: string;
  /** The folder of the page's JavaScript chunks, from the repository's root. */
  readonly assets: string;
  /** A file that names the page's entry chunk first (`/assets/<entry>.js`), from the repository's root. */
  readonly entryFile: { readonly dir: string; readonly prefix: string };
  /** Whether the component budgets apply: only the probe has a chunk per component. */
  readonly budgets: boolean;
}

const KB = 1000;

export const BUNDLE_BUDGETS: readonly BundleBudget[] = [
  // The DataTable budgets: each is the size measured on 2027-01-01 at de9389a3, with this probe set, plus about 10%
  // (answer 47). The DataTable's first budget, 30 kB, was a guess made before it had any feature; the owner can
  // tighten these (PERFORMANCE.md, "The DataTable at integration").
  // Measured 358.6 kB: the DataTable imported through its entry, which re-exports every feature.
  { component: "DataTable (through its entry)", chunk: "probe-data-table", part: "static", gzipBytes: 395 * KB },
  // Measured 171.4 kB: the component alone.
  { component: "DataTable (component)", chunk: "probe-table-core", part: "static", gzipBytes: 189 * KB },
  // Measured 278.2 kB: with recordsPreset(), a list page.
  { component: "DataTable + recordsPreset", chunk: "probe-table-records", part: "static", gzipBytes: 307 * KB },
  // Measured 235.2 kB: with scorecardPreset(), an analytics page.
  { component: "DataTable + scorecardPreset", chunk: "probe-table-scorecard", part: "static", gzipBytes: 259 * KB },
  // Measured 175.2 kB on 2027-01-01 at de9389a3, plus about 10%; the first budget was 170 kB.
  { component: "Cell renderers", chunk: "probe-cell-renderers", part: "static", gzipBytes: 193 * KB },
  // Measured 227.9 kB on 2027-01-01 at de9389a3, plus about 10%; the first budget was 240 kB.
  { component: "Spreadsheet", chunk: "probe-spreadsheet", part: "static", gzipBytes: 251 * KB },
  { component: "XLSX adapter", chunk: "probe-xlsx", part: "static", gzipBytes: 35 * KB },
  { component: "ExcelJS (lazy)", chunk: "probe-xlsx", part: "lazy", gzipBytes: 280 * KB },
  { component: "PDF renderer", chunk: "probe-pdf", part: "static", gzipBytes: 3 * KB },
  { component: "jsPDF + jspdf-autotable (lazy)", chunk: "probe-pdf", part: "lazy", gzipBytes: 160 * KB },
  { component: "Import worker", chunk: "probe-import-worker", part: "worker", gzipBytes: 45 * KB },
];

export const LAZY_ONLY: readonly LazyOnly[] = [
  { name: "ExcelJS", marker: "xl/workbook.xml" },
  { name: "jsPDF", marker: "jsPDF PubSub Error" },
  { name: "jspdf-autotable", marker: "Could not apply autoTable plugin" },
  { name: "the import worker", marker: "The file could not be parsed (" },
];

/** The TanStack Start manifest names the root route's entry chunk first. */
const TANSTACK_ENTRY = { prefix: "_tanstack-start-manifest" };

export const BUNDLE_TARGETS: readonly BundleTarget[] = [
  {
    name: "bundle probe",
    assets: "packages/ui/dist/bundle-probe/assets",
    entryFile: { dir: "packages/ui/dist/bundle-probe", prefix: "index.html" },
    budgets: true,
  },
  {
    name: "admin",
    assets: "apps/admin/dist/client/assets",
    entryFile: { dir: "apps/admin/dist/server/assets", ...TANSTACK_ENTRY },
    budgets: false,
  },
  {
    name: "web",
    assets: "apps/web/dist/client/assets",
    entryFile: { dir: "apps/web/dist/server/assets", ...TANSTACK_ENTRY },
    budgets: false,
  },
];
