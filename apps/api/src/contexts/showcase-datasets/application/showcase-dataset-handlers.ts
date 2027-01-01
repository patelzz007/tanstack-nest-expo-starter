import type { Type } from "@nestjs/common";

import { ChangeDatasetRowHandler } from "./commands/change-dataset-row.js";
import { AnalyseDatasetHandler } from "./queries/analyse-dataset.js";
import { CountDatasetFacetsHandler } from "./queries/count-dataset-facets.js";
import { ExportDatasetHandler } from "./queries/export-dataset.js";
import { GetDatasetMetaHandler } from "./queries/get-dataset-meta.js";
import { ReadDatasetPageHandler } from "./queries/read-dataset-page.js";

/** Every handler of the showcase datasets: the grid's reads, the description, and the change of a row. */
export const SHOWCASE_DATASET_HANDLERS: readonly Type[] = [
  ReadDatasetPageHandler,
  CountDatasetFacetsHandler,
  AnalyseDatasetHandler,
  ExportDatasetHandler,
  GetDatasetMetaHandler,
  ChangeDatasetRowHandler,
];
