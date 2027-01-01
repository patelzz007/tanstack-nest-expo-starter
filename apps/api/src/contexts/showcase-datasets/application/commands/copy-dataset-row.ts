import { Inject } from "@nestjs/common";
import { Command, CommandHandler, type ICommandHandler } from "@nestjs/cqrs";
import type { ShowcaseRowVersion } from "@repo/contracts";

import type { DatasetCellValue } from "../../domain/showcase-dataset.js";
import { ShowcaseDatasetRepository } from "../ports/showcase-datasets.js";
import { findDataset } from "../queries/find-dataset.js";
import { DatasetChangeRejectedError, DatasetRowNotFoundError } from "../showcase-dataset-errors.js";

/** Adds a copy of one row of a dataset, with some fields set on the copy: a "Duplicate" of a row's menu. */
export class CopyDatasetRowCommand extends Command<ShowcaseRowVersion> {
  public constructor(
    public readonly datasetId: string,
    public readonly rowId: string,
    public readonly changes: ReadonlyMap<string, DatasetCellValue>,
  ) {
    super();
  }
}

/**
 * Copies the row with every stored field, those no grid reads too (a campaign's daily figures), which an added row
 * could not carry, then sets the changes; held in memory until the API stops. Answers the copy's id and version.
 */
@CommandHandler(CopyDatasetRowCommand)
export class CopyDatasetRowHandler implements ICommandHandler<CopyDatasetRowCommand> {
  public constructor(@Inject(ShowcaseDatasetRepository) private readonly datasets: ShowcaseDatasetRepository) {}

  /** The copy's id and first version. Fails when the dataset or the row is missing, or a change is refused. */
  public async execute({ datasetId, rowId, changes }: CopyDatasetRowCommand): Promise<ShowcaseRowVersion> {
    const { dataset } = await findDataset(this.datasets, datasetId);
    const outcome = dataset.copy(rowId, changes);
    switch (outcome.kind) {
      case "applied":
        return { rowId: outcome.rowId, version: outcome.version };
      case "missing":
        throw new DatasetRowNotFoundError();
      case "rejected":
        throw new DatasetChangeRejectedError(outcome.issues);
    }
  }
}
