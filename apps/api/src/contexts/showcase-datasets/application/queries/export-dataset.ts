import { Inject } from "@nestjs/common";
import { type IQueryHandler, Query, QueryHandler } from "@nestjs/cqrs";
import type { GridExportRequest } from "@repo/contracts";

import { type DatasetExportTable, ShowcaseDatasetGrid, ShowcaseDatasetRepository } from "../ports/showcase-datasets.js";
import { findDataset } from "./find-dataset.js";

/** Every row of a dataset that a grid's query matches, in its order, as a table for a file. */
export class ExportDatasetQuery extends Query<DatasetExportTable> {
  public constructor(
    public readonly datasetId: string,
    public readonly request: GridExportRequest,
  ) {
    super();
  }
}

/** Reads the table. */
@QueryHandler(ExportDatasetQuery)
export class ExportDatasetHandler implements IQueryHandler<ExportDatasetQuery> {
  public constructor(
    @Inject(ShowcaseDatasetRepository) private readonly datasets: ShowcaseDatasetRepository,
    @Inject(ShowcaseDatasetGrid) private readonly grid: ShowcaseDatasetGrid,
  ) {}

  /** The table that was asked for. Its rows become text only as the file is written. */
  public async execute({ datasetId, request }: ExportDatasetQuery): Promise<DatasetExportTable> {
    const { dataset } = await findDataset(this.datasets, datasetId);
    return this.grid.exportTable(dataset, request);
  }
}
