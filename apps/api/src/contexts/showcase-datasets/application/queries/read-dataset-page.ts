import { Inject } from "@nestjs/common";
import { type IQueryHandler, Query, QueryHandler } from "@nestjs/cqrs";
import type { GridPage, GridTreeQuery } from "@repo/contracts";

import type { DatasetRow } from "../../domain/showcase-dataset.js";
import type { SloWhatIf } from "../../domain/slo-measure.js";
import { ShowcaseDatasetGrid, ShowcaseDatasetRepository } from "../ports/showcase-datasets.js";
import { datasetUnder, NO_WHAT_IF } from "./dataset-under-what-if.js";
import { findDataset } from "./find-dataset.js";

/** One page of a dataset's rows that a grid asks for, of a set of SLOs under a what-if when one is given (D4). */
export class ReadDatasetPageQuery extends Query<GridPage<DatasetRow>> {
  public constructor(
    public readonly datasetId: string,
    public readonly query: GridTreeQuery,
    public readonly whatIf: SloWhatIf = NO_WHAT_IF,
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

  /** The page that was asked for. Fails when a what-if is given for a dataset that holds no SLOs. */
  public async execute({ datasetId, query, whatIf }: ReadDatasetPageQuery): Promise<GridPage<DatasetRow>> {
    const { dataset } = await findDataset(this.datasets, datasetId);
    return this.grid.page(datasetUnder(dataset, whatIf), query);
  }
}
