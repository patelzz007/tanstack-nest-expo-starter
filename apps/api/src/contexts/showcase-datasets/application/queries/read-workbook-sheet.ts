import { Inject } from "@nestjs/common";
import { type IQueryHandler, Query, QueryHandler } from "@nestjs/cqrs";
import type { GridPage, GridQuery } from "@repo/contracts";

import { sheetDataset, sheetRowOf } from "../../domain/dataset-workbook.js";
import type { DatasetRow } from "../../domain/showcase-dataset.js";
import { ShowcaseDatasetGrid, ShowcaseDatasetRepository } from "../ports/showcase-datasets.js";
import { DatasetSheetNotFoundError } from "../showcase-dataset-errors.js";
import { findDataset } from "./find-dataset.js";

/** One page of the rows of a sheet of a dataset's workbook (#51, D22), in the sheet's order. */
export class ReadWorkbookSheetQuery extends Query<GridPage<DatasetRow>> {
  public constructor(
    public readonly datasetId: string,
    public readonly sheetId: string,
    public readonly query: GridQuery,
  ) {
    super();
  }
}

/** Reads the page. */
@QueryHandler(ReadWorkbookSheetQuery)
export class ReadWorkbookSheetHandler implements IQueryHandler<ReadWorkbookSheetQuery> {
  public constructor(
    @Inject(ShowcaseDatasetRepository) private readonly datasets: ShowcaseDatasetRepository,
    @Inject(ShowcaseDatasetGrid) private readonly grid: ShowcaseDatasetGrid,
  ) {}

  /** The page. Fails when the dataset is missing, or has no workbook or no such sheet. */
  public async execute({ datasetId, sheetId, query }: ReadWorkbookSheetQuery): Promise<GridPage<DatasetRow>> {
    const { workbook } = await findDataset(this.datasets, datasetId);
    const rows = workbook?.rows(sheetId) ?? null;
    if (rows === null) throw new DatasetSheetNotFoundError();
    const page = this.grid.page(sheetDataset(datasetId, sheetId, rows), query);
    return { ...page, rows: page.rows.map(sheetRowOf) };
  }
}
