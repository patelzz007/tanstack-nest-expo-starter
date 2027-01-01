import { Inject } from "@nestjs/common";
import { type IQueryHandler, Query, QueryHandler } from "@nestjs/cqrs";
import type { GridAnalyticsRequest, GridAnalyticsResult } from "@repo/contracts";

import type { DatasetRow } from "../../domain/showcase-dataset.js";
import { ShowcaseDatasetGrid, ShowcaseDatasetRepository } from "../ports/showcase-datasets.js";
import { findDataset } from "./find-dataset.js";

/**
 * The analytics of a dataset's matching rows (#51): its groups, with their aggregates and the rows of the open ones,
 * or a pivot. The API groups and aggregates; the grid only draws the answer.
 */
export class AnalyseDatasetQuery extends Query<GridAnalyticsResult<DatasetRow>> {
  public constructor(
    public readonly datasetId: string,
    public readonly request: GridAnalyticsRequest,
  ) {
    super();
  }
}

/** Reads the analytics. */
@QueryHandler(AnalyseDatasetQuery)
export class AnalyseDatasetHandler implements IQueryHandler<AnalyseDatasetQuery> {
  public constructor(
    @Inject(ShowcaseDatasetRepository) private readonly datasets: ShowcaseDatasetRepository,
    @Inject(ShowcaseDatasetGrid) private readonly grid: ShowcaseDatasetGrid,
  ) {}

  /** The analytics that were asked for. */
  public async execute({ datasetId, request }: AnalyseDatasetQuery): Promise<GridAnalyticsResult<DatasetRow>> {
    const { dataset } = await findDataset(this.datasets, datasetId);
    return this.grid.analytics(dataset, request);
  }
}
