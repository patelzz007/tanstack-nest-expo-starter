// The todos by status, counted by the API (#51, round 2): a grouped DataTable whose groups, counts and open groups'
// todos come from `todoGrid.analytics`. The groups start closed, so it reads as two counts; a group opens to its todos,
// and the headers sort the groups (by status) and the todos inside them (by title or date) on the server. Ticking a
// status selects every todo in it, loaded or not; the bar then marks them done or to do in one call, after the count.

import type { Todo } from "@repo/contracts";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@repo/ui/components/card";
import {
  type BulkAction,
  bulkActions,
  columnSizing,
  DataTable,
  type DataTableColumnDef,
  type DataTableFeature,
  grouping,
  rowSelection,
  sorting,
} from "@repo/ui/components/data-table";
import { CircleCheck, CircleDashed } from "lucide-react";
import { type JSX, useState } from "react";

import { TODO_STATUS_ACTIONS, type TodoAnalyticsPorts, useTodoAnalyticsPorts } from "../application/todo-analytics";
import { TimeAgo } from "./time-ago";

/** A status group's name: "Done" and "To do", not the flag's text. */
function statusName(_level: string, key: string): string {
  return key === "true" ? "Done" : "To do";
}

// Widths that about fill the card, so the checkbox column keeps its own width: a sized table shares the space left over.
const COLUMNS: readonly DataTableColumnDef<Todo>[] = [
  { accessorKey: "title", header: "Todo", size: 520 },
  { accessorKey: "done", header: "Status", size: 180, cell: ({ row }) => (row.original.done ? "Done" : "To do") },
  {
    accessorKey: "updatedAt",
    header: "Last changed",
    size: 220,
    meta: { align: "end" },
    cell: ({ row }) => <TimeAgo epochMs={row.original.updatedAt} />,
  },
];

const STATUS_ACTIONS: readonly BulkAction[] = [
  { id: TODO_STATUS_ACTIONS.done, label: "Mark done", icon: <CircleCheck /> },
  { id: TODO_STATUS_ACTIONS.toDo, label: "Mark to do", icon: <CircleDashed /> },
];

/** The panel's features, over its command port. */
function featuresOf(commands: TodoAnalyticsPorts["commands"]): readonly DataTableFeature[] {
  return [
    grouping({ columns: ["done"], defaultExpanded: false, control: false, labels: { groupName: statusName } }),
    sorting(),
    columnSizing(),
    rowSelection({ rowLabel: (row) => row.getValue<string>("title") }),
    bulkActions({ port: commands, actions: STATUS_ACTIONS, labels: { bar: "Selected todos" } }),
  ];
}

/** A todo's id. */
function todoId(todo: Todo): string {
  return todo.id;
}

/** How many todos are done and how many are still to do, each opening to its todos, and a status for many at once. */
export function TodosByStatus(): JSX.Element {
  const { source, commands } = useTodoAnalyticsPorts();
  // Built once: the table reads its feature list on its first render.
  const [features] = useState((): readonly DataTableFeature[] => featuresOf(commands));
  return (
    <Card>
      <CardHeader>
        <CardTitle>By status</CardTitle>
        <CardDescription>Counted by the server. Open a status to see its todos.</CardDescription>
      </CardHeader>
      <CardContent>
        <DataTable
          analyticsSource={source}
          columns={COLUMNS}
          getRowId={todoId}
          aria-label="Todos by status"
          features={features}
          initialAnalyticsState={{ grouping: [{ column: "done" }] }}
        />
      </CardContent>
    </Card>
  );
}
