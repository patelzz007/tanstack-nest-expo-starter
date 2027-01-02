import { Inject } from "@nestjs/common";
import { Command, CommandHandler, type ICommandHandler } from "@nestjs/cqrs";
import type { ShowcaseRowVersion } from "@repo/contracts";

import type { DatasetNewValue, DatasetPlace } from "../../domain/showcase-dataset.js";
import { ShowcaseDatasetRepository } from "../ports/showcase-datasets.js";
import { findDataset } from "../queries/find-dataset.js";
import { DatasetChangeRejectedError, DatasetPlaceRejectedError, DatasetRowNotFoundError } from "../showcase-dataset-errors.js";

/**
 * Adds a copy of one row of a dataset, with some fields set on the copy, last or where `place` says (right after the
 * original, say): a "Duplicate" of a row's menu.
 */
export class CopyDatasetRowCommand extends Command<ShowcaseRowVersion> {
  public constructor(
    public readonly datasetId: string,
    public readonly rowId: string,
    public readonly changes: ReadonlyMap<string, DatasetNewValue>,
    public readonly place: DatasetPlace = undefined,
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

  /** The copy's id and first version. Fails when the dataset or the row is missing, a change is refused, or the place names no row. */
  public async execute({ datasetId, rowId, changes, place }: CopyDatasetRowCommand): Promise<ShowcaseRowVersion> {
    const { dataset } = await findDataset(this.datasets, datasetId);
    const outcome = dataset.copy(rowId, changes, place);
    switch (outcome.kind) {
      case "applied":
        return { rowId: outcome.rowId, version: outcome.version };
      case "missing":
        throw new DatasetRowNotFoundError();
      case "rejected":
        throw new DatasetChangeRejectedError(outcome.issues);
      case "misplaced":
        throw new DatasetPlaceRejectedError(outcome.issue);
    }
  }
}
