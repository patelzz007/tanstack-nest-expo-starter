import { Inject } from "@nestjs/common";
import { Command, CommandHandler, type ICommandHandler } from "@nestjs/cqrs";
import type { ShowcaseRowVersion } from "@repo/contracts";

import { isJobQueue, retriedJob } from "../../domain/job-queue.js";
import type { DatasetRow } from "../../domain/showcase-dataset.js";
import { ShowcaseDatasetRepository } from "../ports/showcase-datasets.js";
import { findDataset } from "../queries/find-dataset.js";
import { DatasetJobNotFailedError, DatasetNotAJobQueueError, DatasetRowNotFoundError } from "../showcase-dataset-errors.js";

/** Puts a failed job back in its queue: the Retry of the job-queue recipe's row menu. */
export class RetryJobCommand extends Command<ShowcaseRowVersion> {
  public constructor(
    public readonly datasetId: string,
    public readonly rowId: string,
  ) {
    super();
  }
}

/** Queues the failed job again from the start, its log saying "Retried", until the API stops. Answers its version. */
@CommandHandler(RetryJobCommand)
export class RetryJobHandler implements ICommandHandler<RetryJobCommand> {
  public constructor(@Inject(ShowcaseDatasetRepository) private readonly datasets: ShowcaseDatasetRepository) {}

  /** The job's id and version. Fails when the dataset is missing or holds no job queue, or the job is missing or has not failed. */
  public async execute({ datasetId, rowId }: RetryJobCommand): Promise<ShowcaseRowVersion> {
    const { dataset } = await findDataset(this.datasets, datasetId);
    if (!isJobQueue(dataset.fields)) throw new DatasetNotAJobQueueError();
    const job = dataset.rows().find((row: DatasetRow): boolean => row[dataset.rowId] === rowId);
    if (job === undefined) throw new DatasetRowNotFoundError();
    const retried = retriedJob(job);
    if (retried === null) throw new DatasetJobNotFailedError();
    dataset.revise(rowId, (): DatasetRow => retried);
    return { rowId, version: dataset.versionOf(rowId) };
  }
}
