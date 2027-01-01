// The showcase datasets' analytics in the tests (#51, round 2: every grouping, total and pivot is computed on the
// server). The API's own executor answers, over the rows a test holds, so a grouped or pivot example shows in a test
// exactly what the API would send: the same groups, order, aggregates and cursors. Only the rows and the fields come
// from the test (its fixture, or the stored dataset).

import type { GridAnalyticsRequest, GridAnalyticsResult, ShowcaseDatasetMeta, ShowcaseRow } from "@repo/contracts";

import { ShowcaseDataset } from "../../../api/src/contexts/showcase-datasets/domain/showcase-dataset";
import { InMemoryDatasetGrid } from "../../../api/src/contexts/showcase-datasets/infrastructure/in-memory-dataset-grid";

const GRID = new InMemoryDatasetGrid();

/** The API's answer to an analytics request over `rows`, read with the fields and row id of `meta`. */
export function analyticsOf(
  meta: ShowcaseDatasetMeta,
  rows: readonly ShowcaseRow[],
  request: GridAnalyticsRequest,
): GridAnalyticsResult<ShowcaseRow> {
  const dataset = new ShowcaseDataset({ id: meta.id, rowId: meta.rowId, fields: meta.fields, rows: [...rows] });
  return GRID.analytics(dataset, request);
}
