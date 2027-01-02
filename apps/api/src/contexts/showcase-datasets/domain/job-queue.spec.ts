import { advancedJobs, isJobQueue, JOB_DONE, JOB_STEP, retriedJob } from "./job-queue.js";
import type { DatasetField, DatasetRow } from "./showcase-dataset.js";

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

/** A job in a state, at a progress. */
function job(id: string, state: string, progress: number, log: readonly string[] = ["Queued"]): DatasetRow {
  return { id, state, progress, attempts: state === "queued" ? 0 : 1, log: [...log] };
}

describe("a job queue", () => {
  it("is a dataset with the four states, a progress, attempts and a list for its log", () => {
    expect(isJobQueue(QUEUE_FIELDS)).toBe(true);
    expect(isJobQueue(QUEUE_FIELDS.filter((one) => one.name !== "attempts"))).toBe(false);
    expect(isJobQueue(QUEUE_FIELDS.map((one) => (one.name === "log" ? field("log", "text") : one)))).toBe(false);
    expect(isJobQueue(QUEUE_FIELDS.map((one) => (one.name === "state" ? field("state", "text", ["queued"]) : one)))).toBe(false);
    expect(isJobQueue(QUEUE_FIELDS.map((one) => (one.name === "state" ? field("state", "text") : one)))).toBe(false);
  });

  it("moves each running job on by a step, and finishes one at 100 with its log saying so", () => {
    const changed = advancedJobs([job("a", "running", 35), job("b", "running", 98), job("c", "queued", 0)], "id");
    expect(changed.get("a")).toMatchObject({ progress: 35 + JOB_STEP, state: "running" });
    expect(changed.get("b")).toEqual({ id: "b", state: "done", progress: JOB_DONE, attempts: 1, log: ["Queued", "Finished"] });
    // A job still ran this tick, so the queued one waits.
    expect(changed.has("c")).toBe(false);
  });

  it("starts the first queued job, one attempt more, once none runs; a done or failed job stays as it is", () => {
    const changed = advancedJobs(
      [job("d", "done", 100), job("f", "failed", 52), job("q1", "queued", 0), job("q2", "queued", 0)],
      "id",
    );
    expect([...changed.keys()]).toEqual(["q1"]);
    expect(changed.get("q1")).toEqual({
      id: "q1",
      state: "running",
      progress: 0,
      attempts: 1,
      log: ["Queued", "Started on worker-1"],
    });
    expect(advancedJobs([job("d", "done", 100)], "id").size).toBe(0);
  });

  it("reads a job without a number or a log as at nought with an empty log", () => {
    const changed = advancedJobs([{ id: "bare", state: "queued", progress: null, attempts: null, log: null }], "id");
    expect(changed.get("bare")).toMatchObject({ attempts: 1, log: ["Started on worker-1"] });
    expect(advancedJobs([{ id: "bare", state: "running", progress: "10", log: "x" }], "id").get("bare")).toMatchObject({
      progress: JOB_STEP,
    });
  });

  it("puts only a failed job back in the queue from the start, its log saying it was retried", () => {
    expect(retriedJob(job("f", "failed", 52, ["Queued", "Out of memory at 52%"]))).toEqual({
      id: "f",
      state: "queued",
      progress: 0,
      attempts: 1,
      log: ["Queued", "Out of memory at 52%", "Retried"],
    });
    expect(retriedJob(job("d", "done", 100))).toBeNull();
  });
});
