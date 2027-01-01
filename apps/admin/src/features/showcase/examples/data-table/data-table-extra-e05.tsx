// Extra scenario E5, Project management (PRESETS.md): tasks grouped by project, each group's budget, spend and hours
// summed exactly, a grand total pinned under the table, and each task's status and owner changed in place. A change is
// a typed edit applied by a pure handler; the key figures above the table follow it.

import { aggregation, analyticsCell, DataTable, grouping, totals, type DataTableColumnDef } from "@repo/ui/components/data-table";
import { cellRenderer } from "@repo/ui/components/data-table-cells/data-table-cells";
import { NativeSelect, NativeSelectOption } from "@repo/ui/components/native-select";
import * as React from "react";

import { projectManagementDataset, SAMPLE_CURRENCY, type ProjectTask } from "@/features/showcase/sample-data/data-grid";

import { ExtraScenario, firstGroupOpen } from "./data-table-extra-shared";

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

/** The tasks after one edit. A task the edit does not name is left as it is, and so is every other task. */
export function applyProjectTaskEdit(tasks: readonly ProjectTask[], edit: ProjectTaskEdit): readonly ProjectTask[] {
  return tasks.map((task): ProjectTask => {
    if (task.id !== edit.taskId) {
      return task;
    }
    return edit.type === "task.set-status"
      ? { ...task, status: edit.status, progress: progressFor(edit.status, task.progress) }
      : { ...task, owner: edit.owner };
  });
}

/** A status from a select's value, or `null` for a value that is not one. */
export function projectTaskStatusOf(value: string): ProjectTaskStatus | null {
  return PROJECT_TASK_STATUSES.find((status): boolean => status.value === value)?.value ?? null;
}

/** The people who own tasks, in alphabetical order. */
export function ownersOf(tasks: readonly ProjectTask[]): readonly string[] {
  return [...new Set(tasks.map((task): string => task.owner))].toSorted((left, right): number => left.localeCompare(right, "en"));
}

const money = analyticsCell(cellRenderer<ProjectTask, "currency">("currency", { currency: SAMPLE_CURRENCY }));
const hours = analyticsCell(cellRenderer<ProjectTask, "number">("number", {}));

/** The columns; `edit` applies a person's change and `owners` lists who can own a task. */
function columnsFor(
  edit: (change: ProjectTaskEdit) => void,
  owners: readonly string[],
): readonly DataTableColumnDef<ProjectTask>[] {
  return [
    { accessorKey: "title", header: "Task" },
    { accessorKey: "project", header: "Project" },
    {
      accessorKey: "owner",
      header: "Owner",
      cell: ({ row }): React.JSX.Element => (
        <NativeSelect
          size="sm"
          className="min-w-36"
          aria-label={`Owner of ${row.original.title}, ${row.original.id}`}
          value={row.original.owner}
          onChange={(event): void => {
            edit({ type: "task.set-owner", taskId: row.original.id, owner: event.target.value });
          }}
        >
          {owners.map((owner): React.JSX.Element => (
            <NativeSelectOption key={owner} value={owner}>
              {owner}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      ),
    },
    {
      accessorKey: "status",
      header: "Status",
      cell: ({ row }): React.JSX.Element => (
        <NativeSelect
          size="sm"
          className="min-w-32"
          aria-label={`Status of ${row.original.title}, ${row.original.id}`}
          value={row.original.status}
          onChange={(event): void => {
            const status = projectTaskStatusOf(event.target.value);
            if (status !== null) {
              edit({ type: "task.set-status", taskId: row.original.id, status });
            }
          }}
        >
          {PROJECT_TASK_STATUSES.map((status): React.JSX.Element => (
            <NativeSelectOption key={status.value} value={status.value}>
              {status.label}
            </NativeSelectOption>
          ))}
        </NativeSelect>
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
      { column: "budget", kind: "money", currency: SAMPLE_CURRENCY, aggregations: ["sum"] },
      { column: "spent", kind: "money", currency: SAMPLE_CURRENCY, aggregations: ["sum"] },
      { column: "estimateHours", aggregations: ["sum"] },
      { column: "loggedHours", aggregations: ["sum"] },
      { column: "progress", aggregations: [{ aggregator: "average", scale: 0, label: "Average" }] },
    ],
  }),
  totals({ subtotals: "header" }),
];

const TASKS: readonly ProjectTask[] = projectManagementDataset.rows().toArray();
/** The project that sorts first starts open; the others are a click away. */
const FIRST_PROJECT_OPEN = firstGroupOpen(TASKS.map((task): string => task.project));

/** Extra scenario E5: tasks by project, with exact subtotals and the status and owner edited in place. */
export function DataTableExtraE05Example(): React.JSX.Element {
  const [tasks, setTasks] = React.useState<readonly ProjectTask[]>(TASKS);
  const edit = React.useCallback((change: ProjectTaskEdit): void => {
    setTasks((current): readonly ProjectTask[] => applyProjectTaskEdit(current, change));
  }, []);
  const owners = React.useMemo((): readonly string[] => ownersOf(TASKS), []);
  const columns = React.useMemo((): readonly DataTableColumnDef<ProjectTask>[] => columnsFor(edit, owners), [edit, owners]);
  return (
    <ExtraScenario kpis={projectManagementDataset.kpis(tasks)} kpiLabel="Key figures of every project">
      <DataTable
        data={tasks}
        columns={columns}
        getRowId={(task): string => task.id}
        aria-label="Project tasks"
        features={FEATURES}
        initialAnalyticsState={{ grouping: [{ column: "project" }], groupExpansion: FIRST_PROJECT_OPEN }}
        maxHeight={560}
      />
    </ExtraScenario>
  );
}
