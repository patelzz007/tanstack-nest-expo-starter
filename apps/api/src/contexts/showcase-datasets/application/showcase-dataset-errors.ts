/** Why a use case of the showcase datasets could not be carried out. */
export type ShowcaseDatasetFailure =
  | "dataset-not-found"
  | "row-not-found"
  | "version-conflict"
  | "change-rejected"
  | "row-rejected"
  | "not-a-visit-plan"
  | "not-an-slo-set"
  | "count-conflict"
  | "not-ordered"
  | "move-rejected"
  | "place-rejected"
  | "not-a-job-queue"
  | "job-not-failed"
  | "sheet-not-found"
  | "cell-rejected";

/** A use case that cannot be carried out. Nothing changed when it is thrown. */
export class ShowcaseDatasetUseCaseError extends Error {
  public override readonly name: string = "ShowcaseDatasetUseCaseError";

  protected constructor(
    public readonly failure: ShowcaseDatasetFailure,
    message: string,
  ) {
    super(message);
  }
}

/** There is no dataset with the id. */
export class DatasetNotFoundError extends ShowcaseDatasetUseCaseError {
  public constructor() {
    super("dataset-not-found", "This dataset does not exist");
  }
}

/** The dataset has no workbook, or its workbook no sheet with the id. */
export class DatasetSheetNotFoundError extends ShowcaseDatasetUseCaseError {
  public constructor() {
    super("sheet-not-found", "This sheet does not exist");
  }
}

/** A save of a sheet sets a cell the sheet does not have. */
export class DatasetCellRejectedError extends ShowcaseDatasetUseCaseError {
  public constructor(issue: string) {
    super("cell-rejected", issue);
  }
}

/** The dataset has no row with the id. */
export class DatasetRowNotFoundError extends ShowcaseDatasetUseCaseError {
  public constructor() {
    super("row-not-found", "This row does not exist");
  }
}

/** The row changed since the version the editor saw. */
export class DatasetRowConflictError extends ShowcaseDatasetUseCaseError {
  public constructor(public readonly version: number) {
    super("version-conflict", "This row changed since it was read. Read it again and retry");
  }
}

/** The change sets a field it may not, or a value that does not fit. */
export class DatasetChangeRejectedError extends ShowcaseDatasetUseCaseError {
  public constructor(public readonly issues: ReadonlyMap<string, string>) {
    super("change-rejected", "The change is not valid");
  }
}

/** The row to add gives a field it may not, leaves out one that cannot be empty, or has a value that does not fit. */
export class DatasetRowRejectedError extends ShowcaseDatasetUseCaseError {
  public constructor(public readonly issues: ReadonlyMap<string, string>) {
    super("row-rejected", "The row is not valid");
  }
}

/** The dataset holds no visit plan, so it has no visits to book or release. */
export class DatasetNotAVisitPlanError extends ShowcaseDatasetUseCaseError {
  public constructor() {
    super("not-a-visit-plan", "This dataset has no visits to book");
  }
}

/** The dataset holds no service-level objectives, so it takes no what-if of an objective or a window. */
export class DatasetNotAnSloSetError extends ShowcaseDatasetUseCaseError {
  public constructor() {
    super("not-an-slo-set", "This dataset has no service-level objectives to measure under a what-if");
  }
}

/** "All matching" now matches another number of rows than the person confirmed: nothing changed. */
export class DatasetMatchCountConflictError extends ShowcaseDatasetUseCaseError {
  public constructor(
    public readonly expectedCount: number,
    public readonly actualCount: number,
  ) {
    super(
      "count-conflict",
      `${String(expectedCount)} rows were confirmed, but ${String(actualCount)} match now. Check the rows and retry`,
    );
  }
}

/** The dataset keeps no manual order, so its rows cannot be moved. */
export class DatasetNotOrderedError extends ShowcaseDatasetUseCaseError {
  public constructor() {
    super("not-ordered", "This dataset keeps no manual order");
  }
}

/** An added row or a copy cannot go where it is asked: after a row the dataset does not hold. */
export class DatasetPlaceRejectedError extends ShowcaseDatasetUseCaseError {
  public constructor(public readonly issue: string) {
    super("place-rejected", "The row cannot go there");
  }
}

/** A tick or a retry of a dataset that holds no job queue. */
export class DatasetNotAJobQueueError extends ShowcaseDatasetUseCaseError {
  public constructor() {
    super("not-a-job-queue", "This dataset holds no job queue");
  }
}

/** A retry of a job that has not failed: only a failed job goes back in the queue. */
export class DatasetJobNotFailedError extends ShowcaseDatasetUseCaseError {
  public constructor() {
    super("job-not-failed", "Only a failed job can be retried");
  }
}

/** The row cannot go where the move puts it: before a row the dataset does not hold, or before itself. */
export class DatasetMoveRejectedError extends ShowcaseDatasetUseCaseError {
  public constructor(public readonly issue: string) {
    super("move-rejected", "The move is not valid");
  }
}
