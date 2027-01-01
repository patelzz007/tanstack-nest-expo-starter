import type { Type } from "@nestjs/common";

import { AddDatasetRowHandler } from "./commands/add-dataset-row.js";
import { ChangeDatasetRowHandler } from "./commands/change-dataset-row.js";
import { ChangeMatchingRowsHandler } from "./commands/change-matching-rows.js";
import { RemoveDatasetRowHandler } from "./commands/remove-dataset-row.js";
import { AnalyseDatasetHandler } from "./queries/analyse-dataset.js";
import { CountDatasetFacetsHandler } from "./queries/count-dataset-facets.js";
import { ExportDatasetHandler } from "./queries/export-dataset.js";
import { GetDatasetMetaHandler } from "./queries/get-dataset-meta.js";
import { ReadDatasetPageHandler } from "./queries/read-dataset-page.js";

/** Every handler of the showcase datasets: the grid's reads, the description, and the writes: change, add and remove a row, and change all matching rows. */
export const SHOWCASE_DATASET_HANDLERS: readonly Type[] = [
  ReadDatasetPageHandler,
  CountDatasetFacetsHandler,
  AnalyseDatasetHandler,
  ExportDatasetHandler,
  GetDatasetMetaHandler,
  ChangeDatasetRowHandler,
  AddDatasetRowHandler,
  RemoveDatasetRowHandler,
  ChangeMatchingRowsHandler,
];
