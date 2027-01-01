import { Inject } from "@nestjs/common";
import { type IQueryHandler, Query, QueryHandler } from "@nestjs/cqrs";
import type { GridPage, GridTreeQuery } from "@repo/contracts";

import type { DatasetRow } from "../../domain/showcase-dataset.js";
import { ShowcaseDatasetGrid, ShowcaseDatasetRepository } from "../ports/showcase-datasets.js";
import { findDataset } from "./find-dataset.js";

/** One page of a dataset's rows that a grid asks for. */
export class ReadDatasetPageQuery extends Query<GridPage<DatasetRow>> {
  public constructor(
    public readonly datasetId: string,
    public readonly query: GridTreeQuery,
  ) {
    super();
  }
}

/** Reads the page. */
@QueryHandler(ReadDatasetPageQuery)
export class ReadDatasetPageHandler implements IQueryHandler<ReadDatasetPageQuery> {
  public constructor(
    @Inject(ShowcaseDatasetRepository) private readonly datasets: ShowcaseDatasetRepository,
    @Inject(ShowcaseDatasetGrid) private readonly grid: ShowcaseDatasetGrid,
  ) {}

  /** The page that was asked for. */
  public async execute({ datasetId, query }: ReadDatasetPageQuery): Promise<GridPage<DatasetRow>> {
    const { dataset } = await findDataset(this.datasets, datasetId);
    return this.grid.page(dataset, query);
  }
}
