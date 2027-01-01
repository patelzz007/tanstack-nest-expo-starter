import { type DeploymentRow, DeploymentRowSchema } from "@repo/contracts/showcase";
import type { BadgeVariant } from "@repo/ui/components/badge";
import {
  analyticsCell,
  DataTable,
  faceting,
  filtering,
  globalSearch,
  rowActions,
  sorting,
  type DataTableColumnDef,
  type DataTableFeature,
  type FacetingOptions,
  type GridColumnFilterEditor,
  type GridRowLabel,
  type GridState,
  type RowAction,
} from "@repo/ui/components/data-table";
import { cellRenderer, type CellRendererSpec } from "@repo/ui/components/data-table-cells/data-table-cells";
import { RotateCw, ScrollText, Undo2 } from "lucide-react";
import * as React from "react";

import { useShowcaseDatasetFacets, useShowcaseDatasetSource } from "@/features/showcase/application/showcase-dataset-source";

import { DataTableFrame } from "./data-table-frame";

/** One deployment of one project: the API's `deployments` dataset. Its search reads the commit and the branch only. */
type Deployment = DeploymentRow;

/** The API's dataset of the deployments. */
const DEPLOYMENTS_DATASET = "deployments";
const DEPLOYMENT_COUNT = 6;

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

/** A deployment's id. */
function getDeploymentId(deployment: Deployment): string {
  return deployment.id;
}

/** A row's name in its menu button ("Actions for Fix checkout total rounding"): its commit, read off the row the API sent. */
const deploymentLabel: GridRowLabel = (row): string => DeploymentRowSchema.parse(row.original).commit;

const COLUMNS: readonly DataTableColumnDef<Deployment>[] = [
  {
    // The commit, with the branch stacked under it. The API's search reads both; the column sorts by the commit.
    accessorKey: "commit",
    header: "Deployment",
    size: 300,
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

/**
 * Search, filters with each choice's live count of matching deployments (counted by `facets`, the API), sorting and
 * the row menu. Made once per facet port: the table reads its feature list once.
 */
function featuresWith(facets: FacetingOptions): readonly DataTableFeature[] {
  return [
    globalSearch(),
    filtering({ columns: FILTER_COLUMNS }),
    faceting(facets),
    sorting(),
    rowActions({ actions: ROW_ACTIONS, rowLabel: deploymentLabel }),
  ];
}

/** The newest deployment first, and every deployment in one read (the table has no pager). */
const INITIAL_STATE: Partial<GridState> = {
  sorting: [{ id: "startedAtEpochMs", desc: true }],
  pagination: { kind: "offset", pageIndex: 0, pageSize: DEPLOYMENT_COUNT },
};

/**
 * Recipe: a deployments list. Three multi-select filters (status, environment, project) narrow the
 * list together with a search over branch and commit; the newest deployment is first.
 */
export function DataTableRecipeDeployments(): React.JSX.Element {
  const source = useShowcaseDatasetSource(DEPLOYMENTS_DATASET, DeploymentRowSchema);
  const facets = useShowcaseDatasetFacets(DEPLOYMENTS_DATASET);
  const features = React.useMemo((): readonly DataTableFeature[] => featuresWith({ port: facets }), [facets]);
  return (
    <DataTableFrame title="Recent deployments" description="Every build of every project, the newest first.">
      <DataTable
        source={source}
        columns={COLUMNS}
        getRowId={getDeploymentId}
        aria-label="Deployments"
        features={features}
        initialState={INITIAL_STATE}
      />
    </DataTableFrame>
  );
}
