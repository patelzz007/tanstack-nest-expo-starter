import { Inject } from "@nestjs/common";
import { type IQueryHandler, Query, QueryHandler } from "@nestjs/cqrs";
import type { ShowcaseDatasetMeta, ShowcaseField } from "@repo/contracts";

import type { DatasetField } from "../../domain/showcase-dataset.js";
import { ShowcaseDatasetRepository } from "../ports/showcase-datasets.js";
import { findDataset } from "./find-dataset.js";

/** A dataset without its rows: its allow-list, its row count and its presentation data. */
export class GetDatasetMetaQuery extends Query<ShowcaseDatasetMeta> {
  public constructor(public readonly datasetId: string) {
    super();
  }
}

/** Describes the dataset. */
@QueryHandler(GetDatasetMetaQuery)
export class GetDatasetMetaHandler implements IQueryHandler<GetDatasetMetaQuery> {
  public constructor(@Inject(ShowcaseDatasetRepository) private readonly datasets: ShowcaseDatasetRepository) {}

  /** The dataset's description, with its rows counted as they are now. */
  public async execute({ datasetId }: GetDatasetMetaQuery): Promise<ShowcaseDatasetMeta> {
    const { dataset, presentation } = await findDataset(this.datasets, datasetId);
    return {
      id: dataset.id,
      rowId: dataset.rowId,
      total: dataset.size,
      fields: dataset.fields.map((field: DatasetField): ShowcaseField => ({
        ...field,
        options: field.options === null ? null : [...field.options],
      })),
      ...presentation,
    };
  }
}
