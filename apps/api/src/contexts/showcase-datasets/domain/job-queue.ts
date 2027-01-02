// The job queue of the showcase's job-queue recipe (#51, D2): background jobs that run, finish, fail and are retried,
// and whose every step is the API's to take. One tick (`advance`) moves each running job on by five points and finishes
// it at 100 ("Finished"); when no job was running, it starts the first queued one ("Started on worker-1", one attempt
// more). A retry puts a failed job back in the queue from the start ("Retried"). The browser only asks for a tick, or a
// retry, and reads the rows again.

import { type DatasetField, type DatasetJson, type DatasetRow, isDatasetJsonList, isDatasetNumber } from "./showcase-dataset.js";

/** How far a running job moves on each tick. */
export const JOB_STEP = 5;

/** The progress at which a job is done. */
export const JOB_DONE = 100;

/** The states of a job, in the order a job goes through them. */
const JOB_STATES = ["queued", "running", "done", "failed"];

/** The fields a job queue holds. */
const JOB_FIELDS = ["state", "progress", "attempts", "log"];

/** Whether a dataset's fields are a job queue's: a state of the four states, a progress, attempts and a log. */
export function isJobQueue(fields: readonly DatasetField[]): boolean {
  const byName = new Map(fields.map((field: DatasetField): [string, DatasetField] => [field.name, field]));
  const options = byName.get("state")?.options ?? [];
  return (
    JOB_FIELDS.every((name: string): boolean => byName.has(name)) &&
    byName.get("log")?.kind === "multi" &&
    JOB_STATES.every((state: string): boolean => options.includes(state))
  );
}

/** A number a job holds, or 0 when it holds none. */
function numberOf(row: DatasetRow, name: string): number {
  const value = row[name];
  return isDatasetNumber(value) ? value : 0;
}

/** A job's log with `entry` at its end. */
function logged(row: DatasetRow, entry: string): DatasetJson[] {
  const log = row["log"];
  return [...(isDatasetJsonList(log) ? log : []), entry];
}

/** A running job one tick on: five points further, or done at 100. */
function stepped(row: DatasetRow): DatasetRow {
  const progress = Math.min(JOB_DONE, numberOf(row, "progress") + JOB_STEP);
  return progress === JOB_DONE ? { ...row, progress, state: "done", log: logged(row, "Finished") } : { ...row, progress };
}

/**
 * One tick of the queue over `rows` (their stored order): each job it changes, by its id read from `rowId`. Each running
 * job moves on; when none was running, the first queued one starts.
 */
export function advancedJobs(rows: readonly DatasetRow[], rowId: string): ReadonlyMap<string, DatasetRow> {
  const changed = new Map<string, DatasetRow>();
  const running = rows.filter((row: DatasetRow): boolean => row["state"] === "running");
  for (const row of running) changed.set(String(row[rowId]), stepped(row));
  const queued = running.length === 0 ? rows.find((row: DatasetRow): boolean => row["state"] === "queued") : undefined;
  if (queued !== undefined) {
    changed.set(String(queued[rowId]), {
      ...queued,
      state: "running",
      attempts: numberOf(queued, "attempts") + 1,
      log: logged(queued, "Started on worker-1"),
    });
  }
  return changed;
}

/** A failed job back in the queue from the start, or `null` for a job that has not failed. */
export function retriedJob(row: DatasetRow): DatasetRow | null {
  if (row["state"] !== "failed") return null;
  return { ...row, state: "queued", progress: 0, log: logged(row, "Retried") };
}
