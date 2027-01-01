import { Inject } from "@nestjs/common";
import { Command, CommandHandler, type ICommandHandler } from "@nestjs/cqrs";
import type { ShowcaseRowVersion } from "@repo/contracts";

import { ShowcaseDatasetRepository } from "../ports/showcase-datasets.js";
import { findDataset } from "../queries/find-dataset.js";
import { DatasetRowNotFoundError } from "../showcase-dataset-errors.js";

/** Puts a removed row of a dataset back: the Undo of a removal. */
export class RestoreDatasetRowCommand extends Command<ShowcaseRowVersion> {
  public constructor(
    public readonly datasetId: string,
    public readonly rowId: string,
  ) {
    super();
  }
}

/** Puts the row back where it stood, every field as it was, until the API stops. Answers its id and next version. */
@CommandHandler(RestoreDatasetRowCommand)
export class RestoreDatasetRowHandler implements ICommandHandler<RestoreDatasetRowCommand> {
  public constructor(@Inject(ShowcaseDatasetRepository) private readonly datasets: ShowcaseDatasetRepository) {}

  /** The row's id and version. Fails when the dataset is missing or holds no removed row with the id. */
  public async execute({ datasetId, rowId }: RestoreDatasetRowCommand): Promise<ShowcaseRowVersion> {
    const { dataset } = await findDataset(this.datasets, datasetId);
    const outcome = dataset.restore(rowId);
    if (outcome.kind === "missing") throw new DatasetRowNotFoundError();
    return { rowId: outcome.rowId, version: outcome.version };
  }
}
