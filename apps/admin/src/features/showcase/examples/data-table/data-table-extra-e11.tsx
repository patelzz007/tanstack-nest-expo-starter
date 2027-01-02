// Extra scenario E11, Agent monitoring (PRESETS.md): agent runs read from the API (`/showcase-datasets/agent-monitoring`,
// #51) through the table's read port, so the table shows its own loading, refreshing and stale states; a Refresh button
// asks again. Each run shows its
// state, how long it has run, its last two hours of activity and whether its heartbeat went quiet (stale). The rows are
// virtualised in a bounded box, sorted and filtered by the server, and the agent column stays pinned.

import { GRID_MAX_PAGE_SIZE, type GridPage, type GridQuery } from "@repo/contracts";
import { type AgentRun, AgentRunSchema } from "@repo/contracts/showcase";
import type { GridCallOptions, GridLoadError, GridResult } from "@repo/ui-kit-logic";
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

import { useShowcaseDatasetSource } from "@/features/showcase/application/showcase-dataset-source";

import { ExtraScenario, useExtraKpis } from "./data-table-extra-shared";

/** The dataset the fleet reads. */
export const AGENTS_DATASET = "agent-monitoring";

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

/**
 * `source` read again: it has no `peek`, so the table loads its page rather than showing the one it holds, and
 * `answered` is told once each read ends. A new port object is how the table is asked to load again.
 */
export function reloadingSource<TRow>(source: GridQueryPort<TRow>, answered: () => void): GridQueryPort<TRow> {
  return {
    capabilities: source.capabilities,
    load: async (query: GridQuery, call: GridCallOptions): Promise<GridResult<GridPage<TRow>, GridLoadError>> => {
      const page = await source.load(query, call);
      answered();
      return page;
    },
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

/** Every run in one answer: the page is as large as the API gives. */
const ALL_RUNS_PAGE: GridQuery["pagination"] = { kind: "offset", pageIndex: 0, pageSize: GRID_MAX_PAGE_SIZE };

/** Extra scenario E11: agent runs from a read port, with a refresh, a stale flag per run and virtualised rows. */
export function DataTableExtraE11Example(): React.JSX.Element {
  const [refreshing, setRefreshing] = React.useState(false);
  const answered = React.useCallback((): void => {
    setRefreshing(false);
  }, []);
  const served = useShowcaseDatasetSource(AGENTS_DATASET, AgentRunSchema);
  const kpis = useExtraKpis(AGENTS_DATASET);
  // The first render shows the page the API gave the server; Refresh swaps in a port that reads it again.
  const [reloaded, setReloaded] = React.useState<GridQueryPort<AgentRun> | null>(null);
  const source = reloaded ?? served;
  return (
    <ExtraScenario
      kpis={kpis}
      kpiLabel="Key figures of the fleet"
      actions={
        <>
          <Button
            variant="outline"
            size="sm"
            onClick={(): void => {
              setRefreshing(true);
              // A new port object makes the table load its query again.
              setReloaded(reloadingSource(served, answered));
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
