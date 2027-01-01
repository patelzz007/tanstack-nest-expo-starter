import { Inject } from "@nestjs/common";
import { Command, CommandHandler, type ICommandHandler } from "@nestjs/cqrs";
import type { GridMatch, ShowcaseRowsChanged } from "@repo/contracts";

import type { DatasetCellValue } from "../../domain/showcase-dataset.js";
import { ShowcaseDatasetGrid, ShowcaseDatasetRepository } from "../ports/showcase-datasets.js";
import { findDataset } from "../queries/find-dataset.js";
import { DatasetChangeRejectedError } from "../showcase-dataset-errors.js";

/** Sets the same fields on every row of a dataset that a filter and search match ("all matching"). */
export class ChangeMatchingRowsCommand extends Command<ShowcaseRowsChanged> {
  public constructor(
    public readonly datasetId: string,
    public readonly match: GridMatch,
    public readonly changes: ReadonlyMap<string, DatasetCellValue>,
  ) {
    super();
  }
}

/**
 * Finds the matching rows with the grid's own filter and search, so "all matching" means what the table showed, and
 * changes them, held in memory until the API stops. Answers how many rows changed, never the rows (CQRS).
 */
@CommandHandler(ChangeMatchingRowsCommand)
export class ChangeMatchingRowsHandler implements ICommandHandler<ChangeMatchingRowsCommand> {
  public constructor(
    @Inject(ShowcaseDatasetRepository) private readonly datasets: ShowcaseDatasetRepository,
    @Inject(ShowcaseDatasetGrid) private readonly grid: ShowcaseDatasetGrid,
  ) {}

  /** How many rows changed. Fails when the dataset is missing, the match is not valid, or a field is refused. */
  public async execute({ datasetId, match, changes }: ChangeMatchingRowsCommand): Promise<ShowcaseRowsChanged> {
    const { dataset } = await findDataset(this.datasets, datasetId);
    const outcome = dataset.changeMany(this.grid.matchingIds(dataset, match), changes);
    if (outcome.kind === "rejected") throw new DatasetChangeRejectedError(outcome.issues);
    return { changed: outcome.changed };
  }
}
