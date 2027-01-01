import { Inject } from "@nestjs/common";
import { Command, CommandHandler, type ICommandHandler } from "@nestjs/cqrs";
import type { ShowcaseRowRemoved } from "@repo/contracts";

import { ShowcaseDatasetRepository } from "../ports/showcase-datasets.js";
import { findDataset } from "../queries/find-dataset.js";
import { DatasetRowConflictError, DatasetRowNotFoundError } from "../showcase-dataset-errors.js";

/** Removes one row of a dataset, if the row is still at the version the remover saw. */
export class RemoveDatasetRowCommand extends Command<ShowcaseRowRemoved> {
  public constructor(
    public readonly datasetId: string,
    public readonly rowId: string,
    public readonly version: number | null,
  ) {
    super();
  }
}

/** Removes the row, until the API stops. Answers the id of the row that went. */
@CommandHandler(RemoveDatasetRowCommand)
export class RemoveDatasetRowHandler implements ICommandHandler<RemoveDatasetRowCommand> {
  public constructor(@Inject(ShowcaseDatasetRepository) private readonly datasets: ShowcaseDatasetRepository) {}

  /** The removed row's id. Fails when the dataset or the row is missing, or the row moved on. */
  public async execute({ datasetId, rowId, version }: RemoveDatasetRowCommand): Promise<ShowcaseRowRemoved> {
    const { dataset } = await findDataset(this.datasets, datasetId);
    const outcome = dataset.remove(rowId, version);
    switch (outcome.kind) {
      case "applied":
        return { rowId };
      case "missing":
        throw new DatasetRowNotFoundError();
      case "conflict":
        throw new DatasetRowConflictError(outcome.version);
    }
  }
}
