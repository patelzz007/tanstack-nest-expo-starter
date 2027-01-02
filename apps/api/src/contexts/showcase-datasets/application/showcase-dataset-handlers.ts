import type { Type } from "@nestjs/common";

import { AddDatasetRowHandler } from "./commands/add-dataset-row.js";
import { AdvanceJobsHandler } from "./commands/advance-jobs.js";
import { BookVisitsHandler } from "./commands/book-visits.js";
import { ChangeDatasetRowHandler } from "./commands/change-dataset-row.js";
import { ChangeMatchingRowsHandler } from "./commands/change-matching-rows.js";
import { ChangeWorkbookCellsHandler } from "./commands/change-workbook-cells.js";
import { CopyDatasetRowHandler } from "./commands/copy-dataset-row.js";
import { MoveDatasetRowHandler } from "./commands/move-dataset-row.js";
import { ReleaseVisitsHandler } from "./commands/release-visits.js";
import { RemoveDatasetRowHandler } from "./commands/remove-dataset-row.js";
import { RestoreDatasetRowHandler } from "./commands/restore-dataset-row.js";
import { RetryJobHandler } from "./commands/retry-job.js";
import { AnalyseDatasetHandler } from "./queries/analyse-dataset.js";
import { CountDatasetFacetsHandler } from "./queries/count-dataset-facets.js";
import { ExportDatasetHandler } from "./queries/export-dataset.js";
import { GetDatasetMetaHandler } from "./queries/get-dataset-meta.js";
import { PreviewImportHandler } from "./queries/preview-import.js";
import { ReadDatasetPageHandler } from "./queries/read-dataset-page.js";
import { ReadWorkbookSheetHandler } from "./queries/read-workbook-sheet.js";

/**
 * Every handler of the showcase datasets: the grid's reads, the description, an import's preview, and the writes: change, add and remove a
 * row, copy a row and restore a removed one, move a row in a manual order, change all matching rows, book a visit plan's visits and release them, tick a job queue and retry a failed job, and read a workbook's sheet and set its cells.
 */
export const SHOWCASE_DATASET_HANDLERS: readonly Type[] = [
  ReadDatasetPageHandler,
  CountDatasetFacetsHandler,
  AnalyseDatasetHandler,
  ExportDatasetHandler,
  GetDatasetMetaHandler,
  PreviewImportHandler,
  ReadWorkbookSheetHandler,
  ChangeDatasetRowHandler,
  AddDatasetRowHandler,
  RemoveDatasetRowHandler,
  CopyDatasetRowHandler,
  RestoreDatasetRowHandler,
  MoveDatasetRowHandler,
  ChangeMatchingRowsHandler,
  BookVisitsHandler,
  ReleaseVisitsHandler,
  AdvanceJobsHandler,
  RetryJobHandler,
  ChangeWorkbookCellsHandler,
];
