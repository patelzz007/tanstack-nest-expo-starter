import { Inject } from "@nestjs/common";
import { type IQueryHandler, Query, QueryHandler } from "@nestjs/cqrs";
import type { GridFacetRequest, GridFacets } from "@repo/contracts";

import { ShowcaseDatasetGrid, ShowcaseDatasetRepository } from "../ports/showcase-datasets.js";
import { findDataset } from "./find-dataset.js";

/** How often each value of some columns occurs among a dataset's matching rows. */
export class CountDatasetFacetsQuery extends Query<GridFacets> {
  public constructor(
    public readonly datasetId: string,
    public readonly request: GridFacetRequest,
  ) {
    super();
  }
}

/** Counts the values. */
@QueryHandler(CountDatasetFacetsQuery)
export class CountDatasetFacetsHandler implements IQueryHandler<CountDatasetFacetsQuery> {
  public constructor(
    @Inject(ShowcaseDatasetRepository) private readonly datasets: ShowcaseDatasetRepository,
    @Inject(ShowcaseDatasetGrid) private readonly grid: ShowcaseDatasetGrid,
  ) {}

  /** The counts that were asked for. */
  public async execute({ datasetId, request }: CountDatasetFacetsQuery): Promise<GridFacets> {
    const { dataset } = await findDataset(this.datasets, datasetId);
    return this.grid.facets(dataset, request);
  }
}
