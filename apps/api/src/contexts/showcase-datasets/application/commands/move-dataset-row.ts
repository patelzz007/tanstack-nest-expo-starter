import { Inject } from "@nestjs/common";
import { Command, CommandHandler, type ICommandHandler } from "@nestjs/cqrs";
import type { ShowcaseRowVersion } from "@repo/contracts";

import { ShowcaseDatasetRepository } from "../ports/showcase-datasets.js";
import { findDataset } from "../queries/find-dataset.js";
import {
  DatasetMoveRejectedError,
  DatasetNotOrderedError,
  DatasetRowConflictError,
  DatasetRowNotFoundError,
} from "../showcase-dataset-errors.js";

/** Moves one row of a dataset in its manual order, before another row or last, if it is still at the mover's version. */
export class MoveDatasetRowCommand extends Command<ShowcaseRowVersion> {
  public constructor(
    public readonly datasetId: string,
    public readonly rowId: string,
    public readonly beforeRowId: string | null,
    public readonly version: number | null,
  ) {
    super();
  }
}

/** Moves the row and numbers every place again, held in memory until the API stops. Answers the moved row's version. */
@CommandHandler(MoveDatasetRowCommand)
export class MoveDatasetRowHandler implements ICommandHandler<MoveDatasetRowCommand> {
  public constructor(@Inject(ShowcaseDatasetRepository) private readonly datasets: ShowcaseDatasetRepository) {}

  /**
   * The moved row's version. Fails when the dataset or the row is missing, the row moved on, the dataset has no manual
   * order, or the row cannot go where it was asked to.
   */
  public async execute({ datasetId, rowId, beforeRowId, version }: MoveDatasetRowCommand): Promise<ShowcaseRowVersion> {
    const { dataset } = await findDataset(this.datasets, datasetId);
    const outcome = dataset.move(rowId, beforeRowId, version);
    switch (outcome.kind) {
      case "applied":
        return { rowId, version: outcome.version };
      case "missing":
        throw new DatasetRowNotFoundError();
      case "conflict":
        throw new DatasetRowConflictError(outcome.version);
      case "unordered":
        throw new DatasetNotOrderedError();
      case "rejected":
        throw new DatasetMoveRejectedError(outcome.issue);
    }
  }
}
