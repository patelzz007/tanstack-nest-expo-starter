import { Inject } from "@nestjs/common";
import { Command, CommandHandler, type ICommandHandler } from "@nestjs/cqrs";
import type { ShowcaseRowVersion } from "@repo/contracts";

import type { DatasetNewValue, DatasetPlace } from "../../domain/showcase-dataset.js";
import { ShowcaseDatasetRepository } from "../ports/showcase-datasets.js";
import { findDataset } from "../queries/find-dataset.js";
import { DatasetPlaceRejectedError, DatasetRowRejectedError } from "../showcase-dataset-errors.js";

/** Adds a row to a dataset, with the values of its fields, last or where `place` says; the dataset makes its id. */
export class AddDatasetRowCommand extends Command<ShowcaseRowVersion> {
  public constructor(
    public readonly datasetId: string,
    public readonly values: ReadonlyMap<string, DatasetNewValue>,
    public readonly place: DatasetPlace = undefined,
  ) {
    super();
  }
}

/** Adds the row, held in memory until the API stops. Answers its id and first version, never the row (CQRS). */
@CommandHandler(AddDatasetRowCommand)
export class AddDatasetRowHandler implements ICommandHandler<AddDatasetRowCommand> {
  public constructor(@Inject(ShowcaseDatasetRepository) private readonly datasets: ShowcaseDatasetRepository) {}

  /** The new row's id and version. Fails when the dataset is missing, a field is refused, or the place names no row. */
  public async execute({ datasetId, values, place }: AddDatasetRowCommand): Promise<ShowcaseRowVersion> {
    const { dataset } = await findDataset(this.datasets, datasetId);
    const outcome = dataset.add(values, place);
    switch (outcome.kind) {
      case "applied":
        return { rowId: outcome.rowId, version: outcome.version };
      case "rejected":
        throw new DatasetRowRejectedError(outcome.issues);
      case "misplaced":
        throw new DatasetPlaceRejectedError(outcome.issue);
    }
  }
}
