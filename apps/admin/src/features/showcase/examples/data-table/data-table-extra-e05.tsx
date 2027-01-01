// Extra scenario E5, Project management (PRESETS.md): tasks grouped by project, each group's budget, spend and hours
// summed exactly, a grand total pinned under the table, and each task's status and owner changed in place. A change is
// a typed edit, sent to the API (`/showcase-datasets/project-management`, #51), which keeps it; the table shows the
// tasks as the API holds them. The key figures are the API's, of every project.

import { type ProjectTask, ProjectTaskSchema } from "@repo/contracts/showcase";
import type { GroupExpansion } from "@repo/ui-kit-logic";
import {
  aggregation,
  analyticsCell,
  DataTable,
  DataTableChoice,
  grouping,
  totals,
  type DataTableChoiceOption,
  type DataTableColumnDef,
} from "@repo/ui/components/data-table";
import { cellRenderer } from "@repo/ui/components/data-table-cells/data-table-cells";
import * as React from "react";

import {
  type ShowcaseRowChangeInput,
  useShowcaseDatasetRowsForAnalytics,
} from "@/features/showcase/application/showcase-dataset-source";

import { EXTRA_CURRENCY, ExtraScenario, firstGroupOpen, useExtraKpis, useRowChanges } from "./data-table-extra-shared";

/** The dataset the tasks come from. */
export const PROJECTS_DATASET = "project-management";

/** A task's status. */
export type ProjectTaskStatus = ProjectTask["status"];

/** The statuses, in the order work moves through them, with their words and tones. */
export const PROJECT_TASK_STATUSES: readonly {
  readonly value: ProjectTaskStatus;
  readonly label: string;
  readonly tone: "neutral" | "info" | "warning" | "danger" | "success";
}[] = [
  { value: "todo", label: "To do", tone: "neutral" },
  { value: "in-progress", label: "In progress", tone: "info" },
  { value: "review", label: "In review", tone: "warning" },
  { value: "blocked", label: "Blocked", tone: "danger" },
  { value: "done", label: "Done", tone: "success" },
];

/** An edit a person makes to one task: a new status or a new owner. */
export type ProjectTaskEdit =
  | { readonly type: "task.set-status"; readonly taskId: string; readonly status: ProjectTaskStatus }
  | { readonly type: "task.set-owner"; readonly taskId: string; readonly owner: string };

/** A task's progress once its status changes: a task to do has none, a done task all of it; others keep theirs. */
export function progressFor(status: ProjectTaskStatus, progress: number): number {
  if (status === "todo") {
    return 0;
  }
  return status === "done" ? 100 : progress;
}

/** The change one edit makes to `task`, whatever its version (the last write wins). */
export function projectTaskChangeOf(task: ProjectTask, edit: ProjectTaskEdit): ShowcaseRowChangeInput {
  const changes: ShowcaseRowChangeInput["changes"] =
    edit.type === "task.set-status"
      ? { status: edit.status, progress: progressFor(edit.status, task.progress) }
      : { owner: edit.owner };
  return {
    datasetId: PROJECTS_DATASET,
    rowId: task.id,
    columnId: edit.type === "task.set-status" ? "status" : "owner",
    changes,
    version: null,
  };
}

/** A status from a select's value, or `null` for a value that is not one. */
export function projectTaskStatusOf(value: string): ProjectTaskStatus | null {
  return PROJECT_TASK_STATUSES.find((status): boolean => status.value === value)?.value ?? null;
}

/** The people who own tasks, in alphabetical order. */
export function ownersOf(tasks: readonly ProjectTask[]): readonly string[] {
  return [...new Set(tasks.map((task): string => task.owner))].toSorted((left, right): number => left.localeCompare(right, "en"));
}

const money = analyticsCell(cellRenderer<ProjectTask, "currency">("currency", { currency: EXTRA_CURRENCY }));
const hours = analyticsCell(cellRenderer<ProjectTask, "number">("number", {}));

/** The columns; `edit` sends a person's change of a task and `owners` lists who can own a task. */
function columnsFor(
  edit: (task: ProjectTask, change: ProjectTaskEdit) => void,
  owners: readonly string[],
): readonly DataTableColumnDef<ProjectTask>[] {
  const ownerOptions = owners.map((owner: string): DataTableChoiceOption => ({ value: owner, label: owner }));
  return [
    { accessorKey: "title", header: "Task" },
    { accessorKey: "project", header: "Project" },
    {
      accessorKey: "owner",
      header: "Owner",
      cell: ({ row }): React.JSX.Element => (
        <DataTableChoice
          className="min-w-36"
          aria-label={`Owner of ${row.original.title}, ${row.original.id}`}
          value={row.original.owner}
          options={ownerOptions}
          onPick={(owner: DataTableChoiceOption): void => {
            edit(row.original, { type: "task.set-owner", taskId: row.original.id, owner: owner.value });
          }}
        />
      ),
    },
    {
      accessorKey: "status",
      header: "Status",
      cell: ({ row }): React.JSX.Element => (
        <DataTableChoice
          className="min-w-32"
          aria-label={`Status of ${row.original.title}, ${row.original.id}`}
          value={row.original.status}
          options={PROJECT_TASK_STATUSES}
          onPick={(status): void => {
            edit(row.original, { type: "task.set-status", taskId: row.original.id, status: status.value });
          }}
        />
      ),
    },
    {
      accessorKey: "priority",
      header: "Priority",
      cell: analyticsCell(
        cellRenderer<ProjectTask, "badge">("badge", {
          variantFor: (task): "red" | "yellow" | "secondary" => {
            if (task.priority === "High") {
              return "red";
            }
            return task.priority === "Medium" ? "yellow" : "secondary";
          },
        }),
      ),
    },
    {
      accessorKey: "progress",
      header: "Progress",
      cell: analyticsCell(cellRenderer<ProjectTask, "progress">("progress", { format: { maximumFractionDigits: 0 } })),
    },
    { accessorKey: "budget", header: "Budget", meta: { align: "end" }, cell: money },
    { accessorKey: "spent", header: "Spent", meta: { align: "end" }, cell: money },
    { accessorKey: "estimateHours", header: "Estimate (h)", meta: { align: "end" }, cell: hours },
    { accessorKey: "loggedHours", header: "Logged (h)", meta: { align: "end" }, cell: hours },
    {
      accessorKey: "dueDate",
      header: "Due",
      cell: analyticsCell(cellRenderer<ProjectTask, "date">("date", { dateOnly: true })),
    },
  ];
}

const FEATURES = [
  grouping({ columns: ["project", "status", "owner", "priority"], defaultExpanded: false }),
  aggregation({
    measures: [
      { column: "budget", kind: "money", currency: EXTRA_CURRENCY, aggregations: ["sum"] },
      { column: "spent", kind: "money", currency: EXTRA_CURRENCY, aggregations: ["sum"] },
      { column: "estimateHours", aggregations: ["sum"] },
      { column: "loggedHours", aggregations: ["sum"] },
      { column: "progress", aggregations: [{ aggregator: "average", scale: 0, label: "Average" }] },
    ],
  }),
  totals({ subtotals: "header" }),
];

/** Extra scenario E5: tasks by project, with exact subtotals and the status and owner edited in place. */
export function DataTableExtraE05Example(): React.JSX.Element {
  // analytics: wired by the analytics track. The grouping and its subtotals run in the browser over every task until
  // then; an edit is the API's, and the tasks are read again once it has it.
  const tasks = useShowcaseDatasetRowsForAnalytics(PROJECTS_DATASET, ProjectTaskSchema);
  const kpis = useExtraKpis(PROJECTS_DATASET);
  const changes = useRowChanges();
  const edit = React.useCallback(
    (task: ProjectTask, change: ProjectTaskEdit): void => {
      void changes.execute(
        { type: "showcase.change-rows", commandId: crypto.randomUUID(), changes: [projectTaskChangeOf(task, change)] },
        {},
      );
    },
    [changes],
  );
  // The owners and the open project are read once, from the tasks first shown, so an edit does not close a group.
  const [owners] = React.useState((): readonly string[] => ownersOf(tasks));
  const [firstProjectOpen] = React.useState((): GroupExpansion => firstGroupOpen(tasks.map((task): string => task.project)));
  const columns = React.useMemo((): readonly DataTableColumnDef<ProjectTask>[] => columnsFor(edit, owners), [edit, owners]);
  return (
    <ExtraScenario kpis={kpis} kpiLabel="Key figures of every project">
      <DataTable
        data={tasks}
        columns={columns}
        getRowId={(task): string => task.id}
        aria-label="Project tasks"
        features={FEATURES}
        initialAnalyticsState={{ grouping: [{ column: "project" }], groupExpansion: firstProjectOpen }}
        maxHeight={560}
      />
    </ExtraScenario>
  );
}
