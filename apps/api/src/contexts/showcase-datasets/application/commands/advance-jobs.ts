import { Inject } from "@nestjs/common";
import { Command, CommandHandler, type ICommandHandler } from "@nestjs/cqrs";
import type { ShowcaseJobsAdvanced, ShowcaseRowVersion } from "@repo/contracts";

import { advancedJobs, isJobQueue } from "../../domain/job-queue.js";
import type { DatasetRow } from "../../domain/showcase-dataset.js";
import { ShowcaseDatasetRepository } from "../ports/showcase-datasets.js";
import { findDataset } from "../queries/find-dataset.js";
import { DatasetNotAJobQueueError } from "../showcase-dataset-errors.js";

/** One tick of a job queue: the job-queue recipe's clock, which the browser only asks for. */
export class AdvanceJobsCommand extends Command<ShowcaseJobsAdvanced> {
  public constructor(public readonly datasetId: string) {
    super();
  }
}

/**
 * Moves each running job on and starts the first queued one when none was running, by the job queue's rule, held in
 * memory until the API stops. Answers the jobs it changed with their versions, never the rows (CQRS).
 */
@CommandHandler(AdvanceJobsCommand)
export class AdvanceJobsHandler implements ICommandHandler<AdvanceJobsCommand> {
  public constructor(@Inject(ShowcaseDatasetRepository) private readonly datasets: ShowcaseDatasetRepository) {}

  /** The jobs the tick changed. Fails when the dataset is missing or holds no job queue. */
  public async execute({ datasetId }: AdvanceJobsCommand): Promise<ShowcaseJobsAdvanced> {
    const { dataset } = await findDataset(this.datasets, datasetId);
    if (!isJobQueue(dataset.fields)) throw new DatasetNotAJobQueueError();
    const jobs: ShowcaseRowVersion[] = [];
    for (const [rowId, job] of advancedJobs(dataset.rows(), dataset.rowId)) {
      dataset.revise(rowId, (): DatasetRow => job);
      jobs.push({ rowId, version: dataset.versionOf(rowId) });
    }
    return { jobs };
  }
}
