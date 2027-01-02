// The showcase datasets' analytics in the tests (#51, round 2: every grouping, total and pivot is computed on the
// server). The grid engine the API runs (@repo/grid-engine) answers, over the rows a test holds, so a grouped or pivot
// example shows in a test exactly what the API would send: the same groups, order, aggregates and cursors. Only the
// rows and the fields come from the test (its fixture, or the stored dataset). The admin reaches the engine only here,
// in its tests' fake API: its own code asks the API.

import type {
  GridAnalyticsRequest,
  GridAnalyticsResult,
  GridExportRequest,
  GridPage,
  GridTreeQuery,
  ShowcaseDatasetMeta,
  ShowcaseRow,
} from "@repo/contracts";
import { analyseRows, csvChunks, exportTable, pageRows, recordCatalog } from "@repo/grid-engine";

/**
 * The API's answer to an analytics request over `rows`, read with the fields and row id of `meta`, and of a tree the
 * `parentField` its match mode walks.
 */
export function analyticsOf(
  meta: ShowcaseDatasetMeta,
  rows: readonly ShowcaseRow[],
  request: GridAnalyticsRequest,
  parentField: string | null = null,
): GridAnalyticsResult<ShowcaseRow> {
  return analyseRows(rows, recordCatalog(meta.fields, meta.rowId, parentField), request);
}

/**
 * The API's page of tree rows (#51, D3): the level a query asks for, the top or the one under its `parentId`, as the
 * engine reads it over `rows` with the fields and row id of `meta` and the tree's `parentField`.
 */
export function treePageOf(
  meta: ShowcaseDatasetMeta,
  parentField: string,
  rows: readonly ShowcaseRow[],
  query: GridTreeQuery,
): GridPage<ShowcaseRow> {
  return pageRows(rows, recordCatalog(meta.fields, meta.rowId, parentField), query);
}

/** The API's CSV file of the rows of `rows` an export request matches, read with the fields and row id of `meta`. */
export function exportOf(meta: ShowcaseDatasetMeta, rows: readonly ShowcaseRow[], request: GridExportRequest): string {
  return [...csvChunks(exportTable(rows, recordCatalog(meta.fields, meta.rowId), request))].join("");
}
