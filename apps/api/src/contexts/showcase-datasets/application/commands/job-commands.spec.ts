import { type DatasetField, type DatasetRow, ShowcaseDataset } from "../../domain/showcase-dataset.js";
import type { ShowcaseDatasetRepository, StoredShowcaseDataset } from "../ports/showcase-datasets.js";
import {
  DatasetJobNotFailedError,
  DatasetNotAJobQueueError,
  DatasetNotFoundError,
  DatasetRowNotFoundError,
} from "../showcase-dataset-errors.js";
import { AdvanceJobsCommand, AdvanceJobsHandler } from "./advance-jobs.js";
import { RetryJobCommand, RetryJobHandler } from "./retry-job.js";

/** A field of the test queue. */
function field(name: string, kind: DatasetField["kind"], options: readonly string[] | null = null): DatasetField {
  return {
    name,
    kind,
    nullable: false,
    sortable: true,
    searchable: false,
    facetable: false,
    editable: false,
    options,
    groupable: false,
    measure: null,
  };
}

const QUEUE_FIELDS: readonly DatasetField[] = [
  field("id", "text"),
  field("state", "text", ["queued", "running", "done", "failed"]),
  field("progress", "number"),
  field("attempts", "number"),
  field("log", "multi"),
];

/** A repository of one job queue of three jobs, and of one dataset that is no queue. */
function repositoryOf(): { repository: ShowcaseDatasetRepository; queue: ShowcaseDataset } {
  const queue = new ShowcaseDataset({
    id: "jobs",
    rowId: "id",
    fields: QUEUE_FIELDS,
    rows: [
      { id: "j-1", state: "running", progress: 95, attempts: 1, log: ["Queued"] },
      { id: "j-2", state: "queued", progress: 0, attempts: 0, log: ["Queued"] },
      { id: "j-3", state: "failed", progress: 52, attempts: 3, log: ["Queued", "Out of memory"] },
    ],
  });
  const other = new ShowcaseDataset({ id: "other", rowId: "id", fields: [field("id", "text")], rows: [{ id: "X" }] });
  const presentation: StoredShowcaseDataset["presentation"] = {
    scenario: { id: "jobs", number: "R", title: "Jobs", catalogue: "example", entry: "DataTable", preset: "records" },
    columns: [],
    kpis: [],
    workbook: null,
  };
  const stores = new Map<string, StoredShowcaseDataset>([
    ["jobs", { dataset: queue, workbook: null, presentation }],
    ["other", { dataset: other, workbook: null, presentation }],
  ]);
  return { queue, repository: { find: async (id: string) => stores.get(id) ?? null } };
}

/** A job of the queue by its id. */
function jobOf(queue: ShowcaseDataset, id: string): DatasetRow | undefined {
  return queue.rows().find((row: DatasetRow): boolean => row["id"] === id);
}

describe("ticking a job queue", () => {
  it("finishes the running job, and starts the queued one on the next tick, each job's version counted", async () => {
    const { queue, repository } = repositoryOf();
    const handler = new AdvanceJobsHandler(repository);
    expect(await handler.execute(new AdvanceJobsCommand("jobs"))).toEqual({ jobs: [{ rowId: "j-1", version: 2 }] });
    expect(jobOf(queue, "j-1")).toMatchObject({ state: "done", progress: 100, log: ["Queued", "Finished"] });
    expect(await handler.execute(new AdvanceJobsCommand("jobs"))).toEqual({ jobs: [{ rowId: "j-2", version: 2 }] });
    expect(jobOf(queue, "j-2")).toMatchObject({ state: "running", attempts: 1 });
  });

  it("refuses a dataset that is missing or holds no job queue", async () => {
    const { repository } = repositoryOf();
    const handler = new AdvanceJobsHandler(repository);
    await expect(handler.execute(new AdvanceJobsCommand("nope"))).rejects.toBeInstanceOf(DatasetNotFoundError);
    await expect(handler.execute(new AdvanceJobsCommand("other"))).rejects.toBeInstanceOf(DatasetNotAJobQueueError);
  });
});

describe("retrying a failed job", () => {
  it("queues it again from the start and answers its version", async () => {
    const { queue, repository } = repositoryOf();
    expect(await new RetryJobHandler(repository).execute(new RetryJobCommand("jobs", "j-3"))).toEqual({
      rowId: "j-3",
      version: 2,
    });
    expect(jobOf(queue, "j-3")).toMatchObject({ state: "queued", progress: 0, log: ["Queued", "Out of memory", "Retried"] });
  });

  it("refuses a job that has not failed or is missing, and a dataset that holds no queue", async () => {
    const { queue, repository } = repositoryOf();
    const handler = new RetryJobHandler(repository);
    await expect(handler.execute(new RetryJobCommand("jobs", "j-2"))).rejects.toBeInstanceOf(DatasetJobNotFailedError);
    await expect(handler.execute(new RetryJobCommand("jobs", "j-9"))).rejects.toBeInstanceOf(DatasetRowNotFoundError);
    await expect(handler.execute(new RetryJobCommand("other", "X"))).rejects.toBeInstanceOf(DatasetNotAJobQueueError);
    expect(queue.versionOf("j-2")).toBe(1);
  });
});
