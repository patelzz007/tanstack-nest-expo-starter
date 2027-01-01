import { utcEpochMs } from "@repo/ui-kit-logic";
import type { BadgeVariant } from "@repo/ui/components/badge";
import {
  analyticsCell,
  DataTable,
  filtering,
  globalSearch,
  rowActions,
  sorting,
  type DataTableColumnDef,
  type GridColumnFilterEditor,
  type GridRowLabel,
  type GridState,
  type RowAction,
} from "@repo/ui/components/data-table";
import { cellRenderer, type CellRendererSpec } from "@repo/ui/components/data-table-cells/data-table-cells";
import { RotateCw, ScrollText, Undo2 } from "lucide-react";
import type * as React from "react";

import { DataTableFrame } from "./data-table-frame";

type DeploymentState = "ready" | "building" | "failed" | "queued";

/** One deployment of one project. */
interface Deployment {
  readonly id: string;
  readonly project: string;
  readonly environment: "production" | "preview";
  readonly branch: string;
  readonly commit: string;
  readonly state: DeploymentState;
  /** How long the build took, in seconds; absent while it has not finished. */
  readonly durationSeconds?: number;
  /** When it started, in epoch milliseconds. */
  readonly startedAtEpochMs: number;
}

const YEAR = 2026;
const MONTH = 11;

export const DEPLOYMENTS: readonly Deployment[] = [
  {
    id: "d-1",
    project: "web",
    environment: "production",
    branch: "main",
    commit: "Fix checkout total rounding",
    state: "ready",
    durationSeconds: 94,
    startedAtEpochMs: utcEpochMs(YEAR, MONTH, 18, 9, 12),
  },
  {
    id: "d-2",
    project: "admin",
    environment: "preview",
    branch: "feat/audit-filters",
    commit: "Add actor filter to audit log",
    state: "building",
    startedAtEpochMs: utcEpochMs(YEAR, MONTH, 18, 9, 40),
  },
  {
    id: "d-3",
    project: "api",
    environment: "production",
    branch: "main",
    commit: "Raise outbox batch size",
    state: "failed",
    durationSeconds: 41,
    startedAtEpochMs: utcEpochMs(YEAR, MONTH, 18, 8, 55),
  },
  {
    id: "d-4",
    project: "web",
    environment: "preview",
    branch: "fix/nav-focus",
    commit: "Keep focus on the open menu",
    state: "ready",
    durationSeconds: 88,
    startedAtEpochMs: utcEpochMs(YEAR, MONTH, 18, 8, 20),
  },
  {
    id: "d-5",
    project: "merchant",
    environment: "preview",
    branch: "feat/payout-csv",
    commit: "Export payouts as CSV",
    state: "queued",
    startedAtEpochMs: utcEpochMs(YEAR, MONTH, 18, 9, 44),
  },
  {
    id: "d-6",
    project: "api",
    environment: "preview",
    branch: "chore/deps",
    commit: "Bump Prisma",
    state: "ready",
    durationSeconds: 120,
    startedAtEpochMs: utcEpochMs(YEAR, MONTH, 17, 17, 3),
  },
];

/** The state as a status pill with words, toned by what it means. */
const STATE: CellRendererSpec<Deployment> = cellRenderer<Deployment, "status">("status", {
  options: [
    { value: "ready", label: "Ready", tone: "success" },
    { value: "building", label: "Building", tone: "info" },
    { value: "failed", label: "Failed", tone: "danger" },
    { value: "queued", label: "Queued", tone: "warning" },
  ],
});

/** When a deployment started, in the viewer's own zone (the platform's while the page hydrates). */
const STARTED: CellRendererSpec<Deployment> = cellRenderer<Deployment, "date">("date", { style: "dateTime" });

/** The environment as a badge, production stronger than preview. */
const ENVIRONMENT: CellRendererSpec<Deployment> = cellRenderer<Deployment, "badge">("badge", {
  variantFor: (deployment: Deployment): BadgeVariant => (deployment.environment === "production" ? "primary-light" : "secondary"),
  labelFor: (deployment: Deployment): string => (deployment.environment === "production" ? "Production" : "Preview"),
});

const SECONDS_PER_MINUTE = 60;

/** A build duration as `1m 34s` or `41s`, or a dash while it is still running. */
export function formatDuration(seconds: number | undefined): string {
  if (seconds === undefined) {
    return "–";
  }
  const minutes = Math.floor(seconds / SECONDS_PER_MINUTE);
  const rest = seconds % SECONDS_PER_MINUTE;
  return minutes === 0 ? `${String(rest)}s` : `${String(minutes)}m ${String(rest)}s`;
}

/** The three filters, in the toolbar's order. Each is any number of choices. */
const FILTER_COLUMNS: Readonly<Record<string, GridColumnFilterEditor>> = {
  state: {
    kind: "multi-select",
    label: "Status",
    options: [
      { value: "ready", label: "Ready" },
      { value: "building", label: "Building" },
      { value: "failed", label: "Failed" },
      { value: "queued", label: "Queued" },
    ],
  },
  environment: {
    kind: "multi-select",
    label: "Environment",
    options: [
      { value: "production", label: "Production" },
      { value: "preview", label: "Preview" },
    ],
  },
  project: {
    kind: "multi-select",
    label: "Project",
    options: ["admin", "api", "merchant", "web"].map((project) => ({ value: project, label: project })),
  },
};

/** The deployments by id, for the row names of the menus. A `Map`, so no id reaches a prototype. */
const DEPLOYMENT_BY_ID: ReadonlyMap<string, Deployment> = new Map(
  DEPLOYMENTS.map((deployment): [string, Deployment] => [deployment.id, deployment]),
);

/** A deployment's id. */
function getDeploymentId(deployment: Deployment): string {
  return deployment.id;
}

/** A deployment's name in words: its commit, or the id for a deployment the recipe does not know. */
export function deploymentName(rowId: string): string {
  return DEPLOYMENT_BY_ID.get(rowId)?.commit ?? rowId;
}

/** A row's name in its menu button ("Actions for Fix checkout total rounding"). */
const deploymentLabel: GridRowLabel = (row): string => deploymentName(row.id);

const COLUMNS: readonly DataTableColumnDef<Deployment>[] = [
  {
    id: "deployment",
    header: "Deployment",
    size: 300,
    // The value holds the commit and the branch, so the search finds either; the cell stacks them.
    accessorFn: (deployment: Deployment): string => `${deployment.commit} ${deployment.branch}`,
    cell: ({ row }): React.JSX.Element => (
      <div className="flex min-w-0 flex-col">
        <span className="truncate font-medium">{row.original.commit}</span>
        <span className="truncate font-mono text-xs text-muted-foreground">{row.original.branch}</span>
      </div>
    ),
  },
  // The search reads the deployment column only: the others are picked with the filters.
  { accessorKey: "project", header: "Project", size: 110, enableGlobalFilter: false },
  { accessorKey: "environment", header: "Environment", size: 130, enableGlobalFilter: false, cell: analyticsCell(ENVIRONMENT) },
  { accessorKey: "state", header: "Status", size: 130, enableGlobalFilter: false, cell: analyticsCell(STATE) },
  {
    accessorKey: "durationSeconds",
    header: "Duration",
    size: 100,
    enableGlobalFilter: false,
    cell: ({ row }): React.JSX.Element => <span className="tabular-nums">{formatDuration(row.original.durationSeconds)}</span>,
    meta: { align: "end" },
  },
  {
    accessorKey: "startedAtEpochMs",
    header: "Started",
    size: 170,
    enableGlobalFilter: false,
    cell: analyticsCell(STARTED),
  },
];

/** What each action does here: nothing, as a demo. A real page opens the logs or sends a command through a port. */
function noop(): void {
  return undefined;
}

const ROW_ACTIONS: readonly RowAction[] = [
  { id: "logs", label: "View build logs", icon: <ScrollText aria-hidden="true" />, onSelect: noop },
  { id: "redeploy", label: "Redeploy", icon: <RotateCw aria-hidden="true" />, onSelect: noop },
  { id: "rollback", label: "Roll back to this", icon: <Undo2 aria-hidden="true" />, onSelect: noop },
];

// TODO(#51 wiring): faceting(), for each filter choice's live count of matching deployments.
/** Search, filters, sorting and the row menu. At module scope: the table reads its feature list once. */
const FEATURES = [
  globalSearch(),
  filtering({ columns: FILTER_COLUMNS }),
  sorting(),
  rowActions({ actions: ROW_ACTIONS, rowLabel: deploymentLabel }),
];

/** The newest deployment first. */
const INITIAL_STATE: Partial<GridState> = { sorting: [{ id: "startedAtEpochMs", desc: true }] };

/**
 * Recipe: a deployments list. Three multi-select filters (status, environment, project) narrow the
 * list together with a search over branch and commit; the newest deployment is first.
 */
export function DataTableRecipeDeployments(): React.JSX.Element {
  return (
    <DataTableFrame title="Deployments" description="Every build of every project, the newest first.">
      <DataTable
        data={DEPLOYMENTS}
        columns={COLUMNS}
        getRowId={getDeploymentId}
        aria-label="Deployments"
        features={FEATURES}
        initialState={INITIAL_STATE}
      />
    </DataTableFrame>
  );
}
