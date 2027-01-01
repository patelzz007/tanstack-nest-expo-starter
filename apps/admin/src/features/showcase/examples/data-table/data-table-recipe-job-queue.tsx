import { Badge } from "@repo/ui/components/badge";
import {
  DataTable,
  rowActions,
  sideSheet,
  type DataTableColumnDef,
  type DataTableFeature,
  type GridColumnMeta,
} from "@repo/ui/components/data-table";
import { Progress, ProgressIndicator, ProgressTrack } from "@repo/ui/components/progress";
import { RotateCcw } from "lucide-react";
import * as React from "react";
import { z } from "zod";

import { DataTableFrame } from "./data-table-frame";

const jobStateSchema = z.enum(["queued", "running", "done", "failed"]);
type JobState = z.output<typeof jobStateSchema>;

/** One background job, as a schema: the log's side sheet reads a row back through it. */
const jobSchema = z.object({
  id: z.string(),
  name: z.string(),
  queue: z.string(),
  state: jobStateSchema,
  /** Work done, 0..100. */
  progress: z.number(),
  attempts: z.number(),
  /** What happened, newest last. */
  log: z.array(z.string()).readonly(),
});

/** One background job. */
type Job = z.output<typeof jobSchema>;
export const INITIAL_JOBS: readonly Job[] = [
  {
    id: "j-1",
    name: "Export orders (November)",
    queue: "exports",
    state: "running",
    progress: 35,
    attempts: 1,
    log: ["Queued", "Started on worker-2"],
  },
  {
    id: "j-2",
    name: "Resize product images",
    queue: "media",
    state: "running",
    progress: 70,
    attempts: 1,
    log: ["Queued", "Started on worker-1"],
  },
  { id: "j-3", name: "Send weekly digest", queue: "email", state: "queued", progress: 0, attempts: 0, log: ["Queued"] },
  {
    id: "j-4",
    name: "Rebuild search index",
    queue: "search",
    state: "failed",
    progress: 52,
    attempts: 3,
    log: ["Queued", "Started on worker-3", "Out of memory at 52%"],
  },
  {
    id: "j-5",
    name: "Sync payouts",
    queue: "payments",
    state: "done",
    progress: 100,
    attempts: 1,
    log: ["Queued", "Started on worker-1", "Finished"],
  },
];

const PROGRESS_DONE = 100;
/** How much a running job advances per tick. */
const PROGRESS_STEP = 5;
export const JOB_TICK_MS = 1000;

/** One tick of the queue: running jobs advance and finish at 100, and the first queued job starts once none is running. */
export function advanceJobs(jobs: readonly Job[]): Job[] {
  const anyRunning = jobs.some((job) => job.state === "running");
  const firstQueued = anyRunning ? undefined : jobs.find((job) => job.state === "queued")?.id;
  return jobs.map((job): Job => {
    if (job.id === firstQueued) {
      return { ...job, state: "running", attempts: job.attempts + 1, log: [...job.log, "Started on worker-1"] };
    }
    if (job.state !== "running") {
      return job;
    }
    const progress = Math.min(PROGRESS_DONE, job.progress + PROGRESS_STEP);
    return progress === PROGRESS_DONE ? { ...job, progress, state: "done", log: [...job.log, "Finished"] } : { ...job, progress };
  });
}

/** Puts a failed job back in the queue from the start. */
export function retryJob(jobs: readonly Job[], id: string): Job[] {
  return jobs.map((job): Job =>
    job.id === id && job.state === "failed" ? { ...job, state: "queued", progress: 0, log: [...job.log, "Retried"] } : job,
  );
}

const STATE_BADGE: Readonly<
  Record<
    JobState,
    { readonly label: string; readonly variant: "info-light" | "warning-light" | "success-light" | "destructive-light" }
  >
> = {
  queued: { label: "Queued", variant: "warning-light" },
  running: { label: "Running", variant: "info-light" },
  done: { label: "Done", variant: "success-light" },
  failed: { label: "Failed", variant: "destructive-light" },
};

/** A row's stable id. */
function getJobId(job: Job): string {
  return job.id;
}

const END_META: GridColumnMeta = { align: "end" };

const COLUMNS: readonly DataTableColumnDef<Job>[] = [
  { accessorKey: "name", header: "Job", size: 230 },
  {
    accessorKey: "queue",
    header: "Queue",
    size: 110,
    cell: ({ row }): React.JSX.Element => <span className="font-mono text-xs">{row.original.queue}</span>,
  },
  {
    accessorKey: "state",
    header: "Status",
    size: 110,
    cell: ({ row }): React.JSX.Element => {
      const badge = STATE_BADGE[row.original.state];
      return <Badge variant={badge.variant}>{badge.label}</Badge>;
    },
  },
  {
    accessorKey: "progress",
    header: "Progress",
    size: 200,
    cell: ({ row }): React.JSX.Element => (
      <div className="flex items-center gap-2">
        <Progress value={row.original.progress} className="flex-1" aria-label={`${row.original.name} progress`}>
          <ProgressTrack>
            <ProgressIndicator className={row.original.state === "failed" ? "bg-destructive" : undefined} />
          </ProgressTrack>
        </Progress>
        <span className="w-10 text-end text-xs text-muted-foreground tabular-nums">{row.original.progress}%</span>
      </div>
    ),
  },
  { accessorKey: "attempts", header: "Attempts", size: 100, meta: END_META },
];

/** A job's log, numbered, oldest first: the body of its side sheet. */
export function JobLog({ job }: { readonly job: Job }): React.JSX.Element {
  return (
    <ol className="grid gap-1 text-sm" aria-label={`Log of ${job.name}`}>
      {job.log.map((entry, index) => (
        // The log only grows at the end, so an entry's position is a stable key.
        <li key={`${job.id}-${String(index)}`} className="flex gap-2">
          <span className="w-6 text-end text-muted-foreground tabular-nums">{index + 1}.</span>
          <span>{entry}</span>
        </li>
      ))}
    </ol>
  );
}

/**
 * The job queue's features: each row opens its log in a side sheet, and a failed job's menu offers Retry. A feature's callbacks
 * serve every row type, so they read the row back through the job schema, or by the state column's value.
 */
export function jobQueueFeatures(onRetry: (jobId: string) => void): readonly DataTableFeature[] {
  return [
    // A side sheet, not a panel under the row: the queue's rows change every tick, and the table closes its row
    // panels whenever its rows change; the sheet stays open, and its log grows as the job runs.
    sideSheet({
      title: (row): string => row.getValue<string>("name"),
      // The rows are the queue's own jobs, so each reads back whole.
      render: (row): React.ReactNode => <JobLog job={jobSchema.parse(row.original)} />,
    }),
    rowActions({
      rowLabel: (row): string => row.getValue<string>("name"),
      actions: [
        {
          id: "retry",
          label: "Retry",
          icon: <RotateCcw />,
          visible: (row): boolean => row.getValue<string>("state") === "failed",
          onSelect: (row): void => {
            onRetry(row.id);
          },
        },
      ],
    }),
  ];
}

/**
 * Recipe: a job queue. A timer advances running jobs and starts the next queued one; each row opens the job's
 * log in a side sheet, and a failed job's Retry (in its row menu) puts it back in the queue.
 */
export function DataTableRecipeJobQueue(): React.JSX.Element {
  const [jobs, setJobs] = React.useState<readonly Job[]>(INITIAL_JOBS);
  // Built once: the table reads its feature list on its first render. `setJobs` never changes.
  const [features] = React.useState((): readonly DataTableFeature[] =>
    jobQueueFeatures((jobId: string): void => {
      setJobs((current) => retryJob(current, jobId));
    }),
  );

  React.useEffect((): (() => void) => {
    const timer = window.setInterval((): void => {
      setJobs(advanceJobs);
    }, JOB_TICK_MS);
    return (): void => {
      window.clearInterval(timer);
    };
  }, []);

  return (
    <DataTableFrame title="Background jobs" description="Running jobs move on every second; open a row for its log.">
      <DataTable data={jobs} columns={COLUMNS} getRowId={getJobId} aria-label="Background jobs" features={features} />
    </DataTableFrame>
  );
}
