import { Inject } from "@nestjs/common";
import { Command, CommandHandler, type ICommandHandler } from "@nestjs/cqrs";
import type { ShowcaseCellsChanged } from "@repo/contracts";

import type { WorkbookCellChange } from "../../domain/dataset-workbook.js";
import { ShowcaseDatasetRepository } from "../ports/showcase-datasets.js";
import { findDataset } from "../queries/find-dataset.js";
import { DatasetCellRejectedError, DatasetSheetNotFoundError } from "../showcase-dataset-errors.js";

/** Sets cells of one sheet of a dataset's workbook (#51, D22): a sheet's save. */
export class ChangeWorkbookCellsCommand extends Command<ShowcaseCellsChanged> {
  public constructor(
    public readonly datasetId: string,
    public readonly sheetId: string,
    public readonly changes: readonly WorkbookCellChange[],
  ) {
    super();
  }
}

/** Sets the cells, all or none, until the API stops. Answers how many now hold something else. */
@CommandHandler(ChangeWorkbookCellsCommand)
export class ChangeWorkbookCellsHandler implements ICommandHandler<ChangeWorkbookCellsCommand> {
  public constructor(@Inject(ShowcaseDatasetRepository) private readonly datasets: ShowcaseDatasetRepository) {}

  /** How many cells changed. Fails when the dataset, its workbook or the sheet is missing, or a cell is off the sheet. */
  public async execute({ datasetId, sheetId, changes }: ChangeWorkbookCellsCommand): Promise<ShowcaseCellsChanged> {
    const { workbook } = await findDataset(this.datasets, datasetId);
    const outcome = workbook?.change(sheetId, changes) ?? { kind: "missing" };
    switch (outcome.kind) {
      case "applied":
        return { changed: outcome.changed };
      case "missing":
        throw new DatasetSheetNotFoundError();
      case "rejected":
        throw new DatasetCellRejectedError(outcome.issue);
    }
  }
}
