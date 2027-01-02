import { Inject } from "@nestjs/common";
import { type IQueryHandler, Query, QueryHandler } from "@nestjs/cqrs";
import type { GridFileExportRequest } from "@repo/contracts";

import {
  type DatasetExportFile,
  DatasetFileWriter,
  ShowcaseDatasetGrid,
  ShowcaseDatasetRepository,
} from "../ports/showcase-datasets.js";
import { findDataset } from "./find-dataset.js";

/** Every row of a dataset that a grid's query matches, in its order, as a CSV file, a workbook or a PDF. */
export class ExportDatasetQuery extends Query<DatasetExportFile> {
  public constructor(
    public readonly datasetId: string,
    public readonly request: GridFileExportRequest,
  ) {
    super();
  }
}

/** Reads the rows and writes the file. */
@QueryHandler(ExportDatasetQuery)
export class ExportDatasetHandler implements IQueryHandler<ExportDatasetQuery> {
  public constructor(
    @Inject(ShowcaseDatasetRepository) private readonly datasets: ShowcaseDatasetRepository,
    @Inject(ShowcaseDatasetGrid) private readonly grid: ShowcaseDatasetGrid,
    @Inject(DatasetFileWriter) private readonly files: DatasetFileWriter,
  ) {}

  /**
   * The file that was asked for. The query is checked before anything is written; a CSV's rows become text only as it
   * is sent, a workbook or a PDF is written whole.
   */
  public async execute({ datasetId, request }: ExportDatasetQuery): Promise<DatasetExportFile> {
    const { dataset } = await findDataset(this.datasets, datasetId);
    const sheet = this.grid.exportSheet(dataset, request);
    return this.files.write(sheet, { format: request.format, title: request.title, timeZone: request.timeZone });
  }
}
