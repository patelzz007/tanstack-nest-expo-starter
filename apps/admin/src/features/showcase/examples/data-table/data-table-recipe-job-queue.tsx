import { BackgroundJobRowSchema, type BackgroundJobRow, type JobState } from "@repo/contracts/showcase";
import { Badge } from "@repo/ui/components/badge";
import {
  DataTable,
  rowActions,
  sideSheet,
  type DataTableColumnDef,
  type DataTableFeature,
  type GridColumnMeta,
  type GridCommandPort,
  type GridRowActionCommand,
} from "@repo/ui/components/data-table";
import { Progress, ProgressIndicator, ProgressTrack } from "@repo/ui/components/progress";
import { RotateCcw } from "lucide-react";
import * as React from "react";

import {
  type ShowcaseRowWrite,
  useShowcaseDatasetSource,
  useShowcaseRowCommands,
} from "@/features/showcase/application/showcase-dataset-source";

import { DataTableFrame } from "./data-table-frame";

/** The API's dataset of the queue: its jobs, and the steps it takes on them. */
export const JOBS_DATASET = "background-jobs";

/** One background job, as the API serves it. */
type Job = BackgroundJobRow;

/** How often the queue asks the API for a tick while a job runs or waits. */
export const JOB_TICK_MS = 1000;

/** A tick of the queue: the API moves each running job on, and starts the next queued one. */
export interface JobTickCommand {
  readonly type: "tick";
  readonly commandId: string;
}

/** What the queue asks the API: a tick, or the Retry of a failed job's row menu. */
export type JobQueueCommand = JobTickCommand | GridRowActionCommand;

/**
 * The writes of a command: a tick, whose answer `onAdvanced` is told, or a retry of a job. The API takes every step;
 * a row action other than Retry is none of its business.
 */
export function jobQueueWrites(
  command: JobQueueCommand,
  onAdvanced: (changed: number) => void,
): readonly ShowcaseRowWrite[] | null {
  if (command.type === "tick") {
    return [{ kind: "advanceJobs", datasetId: JOBS_DATASET, onAdvanced: ({ jobs }): void => onAdvanced(jobs.length) }];
  }
  return command.actionId === "retry" ? [{ kind: "retryJob", datasetId: JOBS_DATASET, rowId: command.rowId }] : null;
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
 * The job queue's features: each row opens its log in a side sheet, and a failed job's menu offers Retry, which `port`
 * sends to the API. A feature's callbacks serve every row type, so they read the row back through the job schema, or
 * by the state column's value.
 */
export function jobQueueFeatures(port: GridCommandPort<GridRowActionCommand>): readonly DataTableFeature[] {
  return [
    // A side sheet, not a panel under the row: the queue's rows change every tick, and the table closes its row
    // panels whenever its rows change; the sheet stays open, and its log grows as the job runs.
    sideSheet({
      title: (row): string => row.getValue<string>("name"),
      // The rows are the queue's own jobs, so each reads back whole.
      render: (row): React.ReactNode => <JobLog job={BackgroundJobRowSchema.parse(row.original)} />,
    }),
    rowActions({
      port,
      rowLabel: (row): string => row.getValue<string>("name"),
      actions: [
        {
          id: "retry",
          label: "Retry",
          icon: <RotateCcw />,
          visible: (row): boolean => row.getValue<string>("state") === "failed",
        },
      ],
    }),
  ];
}

/** Whether the queue still has work: set by each tick's answer and by a retry, read by the timer between renders. */
class QueueWork {
  private busy = true;

  /** Whether a tick is worth asking for. */
  public readonly isBusy = (): boolean => this.busy;

  /** Sets whether the queue has work left. */
  public readonly set = (busy: boolean): void => {
    this.busy = busy;
  };
}

/**
 * Recipe: a job queue on the API. While a job runs or waits, the table asks the API for a tick every second: the API
 * moves running jobs on, finishes them at 100 and starts the next queued one, and the table reads the jobs again. Each
 * row opens the job's log in a side sheet, and a failed job's Retry (in its row menu) asks the API to queue it again.
 * The browser never moves a job itself. The queue is the API's, so it is where the last visitor left it.
 */
export function DataTableRecipeJobQueue(): React.JSX.Element {
  const source = useShowcaseDatasetSource(JOBS_DATASET, BackgroundJobRowSchema);
  const [work] = React.useState((): QueueWork => new QueueWork());
  const route = React.useCallback(
    (command: JobQueueCommand): readonly ShowcaseRowWrite[] | null => {
      // A retry queues a job again: the queue has work once more.
      if (command.type !== "tick") work.set(true);
      return jobQueueWrites(command, (changed: number): void => work.set(changed > 0));
    },
    [work],
  );
  const commands = useShowcaseRowCommands<JobQueueCommand>(route);
  // Built once: the table reads its feature list on its first render.
  const [features] = React.useState((): readonly DataTableFeature[] => jobQueueFeatures(commands));

  React.useEffect((): (() => void) => {
    let tick = 0;
    const timer = window.setInterval((): void => {
      if (!work.isBusy()) return;
      tick += 1;
      void commands.execute({ type: "tick", commandId: `tick-${String(tick)}` }, {});
    }, JOB_TICK_MS);
    return (): void => {
      window.clearInterval(timer);
    };
  }, [commands, work]);

  return (
    <DataTableFrame title="Background jobs" description="Running jobs move on every second; open a row for its log.">
      <DataTable source={source} columns={COLUMNS} getRowId={getJobId} aria-label="Background jobs" features={features} />
    </DataTableFrame>
  );
}
