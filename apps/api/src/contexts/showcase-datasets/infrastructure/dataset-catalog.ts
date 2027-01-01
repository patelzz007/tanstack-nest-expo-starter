// A dataset's allow-list as the grid protocol reads it: the grid engine's catalog of records described by the
// dataset's fields (`recordCatalog` in @repo/grid-engine), so a value of another kind than its field's counts as empty,
// as the client's catalogue always read it. Only the listed fields reach a query; a name from a request never reads a row.
import { type GridCatalog, recordCatalog } from "@repo/grid-engine";

import type { DatasetRow, ShowcaseDataset } from "../domain/showcase-dataset.js";

const CATALOGS = new WeakMap<ShowcaseDataset, GridCatalog<DatasetRow>>();

/**
 * The grid catalog of a dataset, made once: of tree rows too, when the dataset names its parent field. The global search
 * looks in its searchable text, choice and list fields.
 */
export function datasetCatalog(dataset: ShowcaseDataset): GridCatalog<DatasetRow> {
  const held = CATALOGS.get(dataset);
  if (held !== undefined) return held;
  const catalog = recordCatalog(dataset.fields, dataset.rowId, dataset.parentField);
  CATALOGS.set(dataset, catalog);
  return catalog;
}
