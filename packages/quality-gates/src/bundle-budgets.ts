// The data grid's bundle budgets (#51, Phase 0 answer 47): a gzip budget per component, measured on the bundle probe
// (packages/ui/test/bundle-probe), and the libraries that must only ever load lazily. `pnpm budgets` warns when a
// component is over its budget or a lazy library reaches a main bundle; it never fails the build.
// Each budget is the size measured on 2027-01-01 rounded up with room to grow; PERFORMANCE.md records both.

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
  { component: "DataTable", chunk: "probe-data-table", part: "static", gzipBytes: 30 * KB },
  { component: "Cell renderers", chunk: "probe-cell-renderers", part: "static", gzipBytes: 170 * KB },
  { component: "Spreadsheet (legacy)", chunk: "probe-spreadsheet", part: "static", gzipBytes: 300 * KB },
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
