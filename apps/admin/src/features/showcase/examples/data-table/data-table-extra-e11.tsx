// Extra scenario E11, Agent monitoring (PRESETS.md): agent runs read from a pretend server through the table's read
// port, so the table shows its own loading, refreshing and stale states; a Refresh button asks again. Each run shows its
// state, how long it has run, its last two hours of activity and whether its heartbeat went quiet (stale). The rows are
// virtualised in a bounded box, sorted and filtered by the server, and the agent column stays pinned.

import type { GridPage, GridQuery } from "@repo/contracts";
import {
  createGridFieldCatalog,
  createMemoryGridWarnings,
  gridErr,
  runGridQuery,
  type GridFieldCatalog,
  type GridLoadError,
  type GridResult,
} from "@repo/ui-kit-logic";
import { Button } from "@repo/ui/components/button";
import {
  analyticsCell,
  columnPinning,
  DataTable,
  filtering,
  sorting,
  virtualization,
  type DataTableColumnDef,
  type GridQueryPort,
} from "@repo/ui/components/data-table";
import { cellRenderer } from "@repo/ui/components/data-table-cells/data-table-cells";
import { RefreshCw } from "lucide-react";
import * as React from "react";

import { agentMonitoringDataset, type AgentRun } from "@/features/showcase/sample-data/data-grid";

import { ExtraScenario } from "./data-table-extra-shared";

/** How long the pretend server takes to answer, in milliseconds. */
export const AGENT_SERVER_LATENCY_MS = 400;

/** A run's state. */
type AgentState = AgentRun["state"];

/** The states, with their words and tones. */
export const AGENT_STATES: readonly {
  readonly value: AgentState;
  readonly label: string;
  readonly tone: "neutral" | "info" | "success" | "danger" | "muted";
}[] = [
  { value: "queued", label: "Queued", tone: "neutral" },
  { value: "running", label: "Running", tone: "info" },
  { value: "succeeded", label: "Succeeded", tone: "success" },
  { value: "failed", label: "Failed", tone: "danger" },
  { value: "cancelled", label: "Cancelled", tone: "muted" },
];

/** The fields the pretend server sorts and filters by: the same ids as the columns. */
export const AGENT_RUN_CATALOG: GridFieldCatalog<AgentRun> = createGridFieldCatalog<AgentRun>(
  [
    { id: "agent", kind: "text", label: "Agent", read: (run): string => run.agent },
    { id: "task", kind: "text", label: "Task", read: (run): string => run.task },
    {
      id: "state",
      kind: "enum",
      label: "State",
      read: (run): string => run.state,
      options: AGENT_STATES.map((state): { readonly value: string; readonly label: string } => ({
        value: state.value,
        label: state.label,
      })),
    },
    { id: "durationMs", kind: "number", label: "Duration", read: (run): number => run.durationMs },
    { id: "steps", kind: "number", label: "Steps", read: (run): number => run.steps },
    { id: "startedAt", kind: "instant", label: "Started", read: (run): number => run.startedAt },
    { id: "lastHeartbeatAt", kind: "instant", label: "Last heartbeat", read: (run): number => run.lastHeartbeatAt },
    { id: "stale", kind: "boolean", label: "Stale", read: (run): boolean => run.stale },
  ],
  createMemoryGridWarnings(),
);

/** What the pretend server answers: the page of `runs` the query asks for, or why it could not. */
type AgentAnswer = GridResult<GridPage<AgentRun>, GridLoadError>;

/** Nothing to tell. */
function ignore(): void {
  return;
}

/**
 * A read port over `runs` that answers after `latencyMs`, as a server would: it filters, sorts and pages the rows
 * itself, then calls `onAnswered`. A cancelled load (a newer query came) answers `aborted`. Make a new port to load
 * again: the table reloads whenever its port object changes.
 */
export function agentRunsPort(
  runs: readonly AgentRun[],
  latencyMs: number,
  onAnswered: () => void = ignore,
): GridQueryPort<AgentRun> {
  return {
    capabilities: { sorting: true, filtering: true, search: false, grouping: false, totals: true },
    load: (query: GridQuery, { signal }): Promise<AgentAnswer> =>
      new Promise<AgentAnswer>((resolve): void => {
        const timer = setTimeout((): void => {
          resolve(runGridQuery(runs, query, AGENT_RUN_CATALOG));
          onAnswered();
        }, latencyMs);
        signal?.addEventListener("abort", (): void => {
          clearTimeout(timer);
          resolve(gridErr({ code: "aborted", message: "A newer query replaced this one" }));
        });
      }),
  };
}

/** A run's duration in whole minutes, hours once it reaches one: "45 min", "1 h 5 min". */
export function durationText(durationMs: number): string {
  const minutes = Math.round(durationMs / 60_000);
  if (minutes < 60) {
    return `${String(minutes)} min`;
  }
  const rest = minutes % 60;
  const hours = `${String(Math.floor(minutes / 60))} h`;
  return rest === 0 ? hours : `${hours} ${String(rest)} min`;
}

const COLUMNS: readonly DataTableColumnDef<AgentRun>[] = [
  { accessorKey: "agent", header: "Agent" },
  { accessorKey: "task", header: "Task", size: 240 },
  {
    accessorKey: "state",
    header: "State",
    cell: analyticsCell(cellRenderer<AgentRun, "status">("status", { options: AGENT_STATES })),
  },
  {
    accessorKey: "durationMs",
    header: "Duration",
    meta: { align: "end" },
    cell: ({ row }): string => durationText(row.original.durationMs),
  },
  {
    accessorKey: "activity",
    header: "Activity, 2 hours",
    enableSorting: false,
    cell: analyticsCell(
      cellRenderer<AgentRun, "sparkline">("sparkline", {
        variant: "bars",
        points: (run): readonly number[] => run.activity,
        toneFor: (run): "danger" | null => (run.state === "failed" ? "danger" : null),
        format: { maximumFractionDigits: 0 },
      }),
    ),
  },
  {
    accessorKey: "steps",
    header: "Steps",
    meta: { align: "end" },
    cell: analyticsCell(cellRenderer<AgentRun, "number">("number", {})),
  },
  {
    accessorKey: "startedAt",
    header: "Started",
    cell: analyticsCell(cellRenderer<AgentRun, "date">("date", { style: "dateTime" })),
  },
  {
    accessorKey: "lastHeartbeatAt",
    header: "Last heartbeat",
    cell: analyticsCell(cellRenderer<AgentRun, "date">("date", { mode: "relative" })),
  },
  {
    accessorKey: "stale",
    header: "Stale",
    cell: analyticsCell(
      cellRenderer<AgentRun, "check">("check", { goodAnswer: "no", showLabel: true, labels: { yes: "Stale" } }),
    ),
  },
];

const FEATURES = [
  filtering({
    columns: {
      state: {
        kind: "select",
        label: "State",
        options: AGENT_STATES.map((state): { readonly value: string; readonly label: string } => ({
          value: state.value,
          label: state.label,
        })),
      },
    },
  }),
  sorting(),
  columnPinning(),
  virtualization({ height: 440 }),
];

const RUNS: readonly AgentRun[] = agentMonitoringDataset.rows().toArray();
const KPIS = agentMonitoringDataset.kpis(RUNS);

/** Every run in one answer: the pretend server's page is as large as the fleet. */
const ALL_RUNS_PAGE: GridQuery["pagination"] = { kind: "offset", pageIndex: 0, pageSize: RUNS.length };

/** Extra scenario E11: agent runs from a read port, with a refresh, a stale flag per run and virtualised rows. */
export function DataTableExtraE11Example(): React.JSX.Element {
  const [refreshing, setRefreshing] = React.useState(false);
  const answered = React.useCallback((): void => {
    setRefreshing(false);
  }, []);
  const [source, setSource] = React.useState<GridQueryPort<AgentRun>>((): GridQueryPort<AgentRun> =>
    agentRunsPort(RUNS, AGENT_SERVER_LATENCY_MS, answered),
  );
  return (
    <ExtraScenario
      kpis={KPIS}
      kpiLabel="Key figures of the fleet"
      actions={
        <>
          <Button
            variant="outline"
            size="sm"
            onClick={(): void => {
              setRefreshing(true);
              // A new port object makes the table load its query again.
              setSource(agentRunsPort(RUNS, AGENT_SERVER_LATENCY_MS, answered));
            }}
          >
            <RefreshCw aria-hidden="true" className={refreshing ? "motion-safe:animate-spin" : undefined} />
            Refresh
          </Button>
          <p role="status" className="text-sm text-muted-foreground">
            {refreshing ? "Asking the server for the latest runs…" : "Stale means running with no heartbeat for 5 minutes."}
          </p>
        </>
      }
    >
      <DataTable
        source={source}
        columns={COLUMNS}
        getRowId={(run): string => run.id}
        aria-label="Agent runs"
        features={FEATURES}
        initialState={{
          pagination: ALL_RUNS_PAGE,
          sorting: [{ id: "startedAt", desc: true }],
          columnPinning: { start: ["agent"], end: [] },
        }}
      />
    </ExtraScenario>
  );
}
