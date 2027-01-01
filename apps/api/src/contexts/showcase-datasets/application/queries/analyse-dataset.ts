import { Inject } from "@nestjs/common";
import { type IQueryHandler, Query, QueryHandler } from "@nestjs/cqrs";
import type { GridAnalyticsRequest, GridAnalyticsResult } from "@repo/contracts";

import type { DatasetRow } from "../../domain/showcase-dataset.js";
import type { SloWhatIf } from "../../domain/slo-measure.js";
import { ShowcaseDatasetGrid, ShowcaseDatasetRepository } from "../ports/showcase-datasets.js";
import { datasetUnder, NO_WHAT_IF } from "./dataset-under-what-if.js";
import { findDataset } from "./find-dataset.js";

/**
 * The analytics of a dataset's matching rows (#51): its groups, with their aggregates and the rows of the open ones,
 * or a pivot. The API groups and aggregates; the grid only draws the answer. A set of SLOs is read under its what-if,
 * when one is given (D4).
 */
export class AnalyseDatasetQuery extends Query<GridAnalyticsResult<DatasetRow>> {
  public constructor(
    public readonly datasetId: string,
    public readonly request: GridAnalyticsRequest,
    public readonly whatIf: SloWhatIf = NO_WHAT_IF,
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

  /** The analytics that were asked for. Fails when a what-if is given for a dataset that holds no SLOs. */
  public async execute({ datasetId, request, whatIf }: AnalyseDatasetQuery): Promise<GridAnalyticsResult<DatasetRow>> {
    const { dataset } = await findDataset(this.datasets, datasetId);
    return this.grid.analytics(datasetUnder(dataset, whatIf), request);
  }
}
