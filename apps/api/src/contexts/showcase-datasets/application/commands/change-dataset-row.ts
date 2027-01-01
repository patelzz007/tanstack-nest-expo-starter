import { Inject } from "@nestjs/common";
import { Command, CommandHandler, type ICommandHandler } from "@nestjs/cqrs";
import type { ShowcaseRowVersion } from "@repo/contracts";

import type { DatasetCellValue } from "../../domain/showcase-dataset.js";
import { ShowcaseDatasetRepository } from "../ports/showcase-datasets.js";
import { findDataset } from "../queries/find-dataset.js";
import { DatasetChangeRejectedError, DatasetRowConflictError, DatasetRowNotFoundError } from "../showcase-dataset-errors.js";

/** Sets some fields of one row of a dataset, if the row is still at the version the editor saw. */
export class ChangeDatasetRowCommand extends Command<ShowcaseRowVersion> {
  public constructor(
    public readonly datasetId: string,
    public readonly rowId: string,
    public readonly changes: ReadonlyMap<string, DatasetCellValue>,
    public readonly version: number | null,
  ) {
    super();
  }
}

/** Changes the row, held in memory until the API stops. Answers the row's new version, never the row (CQRS). */
@CommandHandler(ChangeDatasetRowCommand)
export class ChangeDatasetRowHandler implements ICommandHandler<ChangeDatasetRowCommand> {
  public constructor(@Inject(ShowcaseDatasetRepository) private readonly datasets: ShowcaseDatasetRepository) {}

  /** The row's new version. Fails when the dataset or the row is missing, the row moved on, or a field is refused. */
  public async execute({ datasetId, rowId, changes, version }: ChangeDatasetRowCommand): Promise<ShowcaseRowVersion> {
    const { dataset } = await findDataset(this.datasets, datasetId);
    const outcome = dataset.change(rowId, changes, version);
    switch (outcome.kind) {
      case "applied":
        return { rowId, version: outcome.version };
      case "missing":
        throw new DatasetRowNotFoundError();
      case "conflict":
        throw new DatasetRowConflictError(outcome.version);
      case "rejected":
        throw new DatasetChangeRejectedError(outcome.issues);
    }
  }
}
