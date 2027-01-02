// What the todos table does with a row (#51): its name, whether it can be picked, and the menu at its end. The grid's
// row parts take any row, so each reads the row back as a todo, and a row that is none offers nothing.

import { type Todo, TodoSchema } from "@repo/contracts";
import type { RowAction } from "@repo/ui/components/data-table";
import { CircleCheck, CircleDashed, Eye, Lock, Pencil, Trash2 } from "lucide-react";

import { isLocked } from "../utils/locked-todos";
import type { OpenTodo } from "./todo-row";

/** A row that the grid hands over: its data is what the table was given, read back as a todo. */
interface AnyRow<TData> {
  readonly original: TData;
}

/** The todo a row shows. The grid's row actions take any row, so the row is read back as a todo. */
export function todoOf<TData>(row: AnyRow<TData>): Todo | null {
  const parsed = TodoSchema.safeParse(row.original);
  return parsed.success ? parsed.data : null;
}

/** Whether a row's todo is locked: an administrator's, which only they can change or delete. */
export function rowIsLocked<TData>(row: AnyRow<TData>): boolean {
  const todo = todoOf(row);
  return todo !== null && isLocked(todo);
}

/** A row's name in words, for its checkbox and its menu. */
export function rowTitle<TData>(row: AnyRow<TData>): string {
  return todoOf(row)?.title ?? "todo";
}

/** An action of a row's menu, which takes any row, as the grid's do. */
export interface TodoRowAction extends Omit<RowAction, "visible" | "onSelect"> {
  readonly visible: <TData>(row: AnyRow<TData>) => boolean;
  readonly onSelect: <TData>(row: AnyRow<TData>) => void;
}

/** What runs `run` with a row's todo, and does nothing for a row that is none. */
function withTodo(run: (todo: Todo) => void): <TData>(row: AnyRow<TData>) => void {
  return <TData,>(row: AnyRow<TData>): void => {
    const todo = todoOf(row);
    if (todo !== null) run(todo);
  };
}

/** Whether a row's todo can be changed and `also` holds for it. */
function open(also: (todo: Todo) => boolean = (): boolean => true): <TData>(row: AnyRow<TData>) => boolean {
  return <TData,>(row: AnyRow<TData>): boolean => {
    const todo = todoOf(row);
    return todo !== null && !isLocked(todo) && also(todo);
  };
}

/** The menu at the end of each row. A locked todo can only be viewed, and the menu says why. */
export function createRowActions(onOpen: OpenTodo, onMark: (todo: Todo, done: boolean) => void): readonly TodoRowAction[] {
  return [
    { id: "view", label: "View", icon: <Eye />, visible: open(), onSelect: withTodo((todo) => onOpen("view", todo)) },
    {
      id: "view-locked",
      label: "View (locked)",
      icon: <Lock />,
      visible: rowIsLocked,
      onSelect: withTodo((todo) => onOpen("view", todo)),
    },
    { id: "edit", label: "Edit", icon: <Pencil />, visible: open(), onSelect: withTodo((todo) => onOpen("edit", todo)) },
    {
      id: "done",
      label: "Mark as done",
      icon: <CircleCheck />,
      visible: open((todo) => !todo.done),
      onSelect: withTodo((todo) => onMark(todo, true)),
    },
    {
      id: "not-done",
      label: "Mark as not done",
      icon: <CircleDashed />,
      visible: open((todo) => todo.done),
      onSelect: withTodo((todo) => onMark(todo, false)),
    },
    {
      id: "remove",
      label: "Delete",
      icon: <Trash2 />,
      destructive: true,
      visible: open(),
      onSelect: withTodo((todo) => onOpen("remove", todo)),
    },
  ];
}
