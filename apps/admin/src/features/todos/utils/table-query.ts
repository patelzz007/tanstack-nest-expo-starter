// The address and the table's state, both ways. The address is where the search, the filter, the order and the page
// live (the Back button and a shared link keep them), so the table's sorting, column filters, search and pagination are
// controlled from it, and each change the table makes is written back to it.

import { type GridPagination, lastPageNumber, type Todo } from "@repo/contracts";
import type { GridRecordTarget } from "@repo/ui-kit-logic";
import type { GridState } from "@repo/ui/components/data-table";
import { z } from "zod";

import { toOrder, toPageRequest, type TodosSearch, TodosSearchSchema, withoutDefaults } from "../models/todos-search";

/** The column the status filter narrows, and its two choices. */
export const STATUS_FILTER = { column: "done", toDo: "to-do", done: "done" };

/** The slices of the table's state that the address holds. */
export type TodoGridState = Pick<GridState, "sorting" | "columnFilters" | "globalFilter" | "pagination">;

/** One change the table made to a slice the address holds, with the slice's new value. */
export type TodoGridChange =
  | { readonly slice: "sorting"; readonly value: GridState["sorting"] }
  | { readonly slice: "columnFilters"; readonly value: GridState["columnFilters"] }
  | { readonly slice: "globalFilter"; readonly value: string }
  | { readonly slice: "pagination"; readonly value: GridPagination };

/** A one-choice filter keeps a list of one. */
const ChoiceSchema = z.array(z.string()).min(1);

/** The filters of the table for what the address says. */
function toColumnFilters(done: boolean | undefined): GridState["columnFilters"] {
  if (done === undefined) return [];
  return [{ id: STATUS_FILTER.column, value: [done ? STATUS_FILTER.done : STATUS_FILTER.toDo] }];
}

/** What the status filter says, as the address has it: done, not done, or either. */
function toDone(filters: GridState["columnFilters"]): boolean | undefined {
  const choice = ChoiceSchema.safeParse(filters.find(({ id }): boolean => id === STATUS_FILTER.column)?.value).data;
  return choice === undefined ? undefined : choice.includes(STATUS_FILTER.done);
}

/**
 * The address in the terms of the table. A page past the end is the last page, as it is for the API. `typed` is what is
 * in the search box: the address has it without the spaces around it, and a space at the end may be the start of a word.
 */
export function toGridState(search: TodosSearch, total: number, typed: string): TodoGridState {
  const { page, limit } = toPageRequest(search);
  const order = toOrder(search);
  const { text = "", done } = search;

  return {
    sorting: order === undefined ? [] : [{ id: order.sort, desc: order.order === "desc" }],
    columnFilters: toColumnFilters(done),
    globalFilter: typed.trim() === text ? typed : text,
    pagination: { kind: "offset", pageIndex: Math.min(page, lastPageNumber(total, limit)) - 1, pageSize: limit },
  };
}

/** What a change in the table does to the address. Whatever changes which todos are shown starts at the first page. */
function applyChange(search: TodosSearch, change: TodoGridChange): TodosSearch {
  const fromStart = { ...search, page: undefined };

  switch (change.slice) {
    case "pagination": {
      const { value } = change;
      if (value.kind === "cursor") return search;
      if (value.pageSize !== toPageRequest(search).limit) return { ...fromStart, size: value.pageSize };
      return { ...search, page: value.pageIndex + 1 };
    }
    case "sorting": {
      // The API sorts by one column. Were more chosen, the last one counts.
      const chosen = change.value.at(-1);
      if (chosen === undefined) return { ...fromStart, sort: undefined, order: undefined };
      // The schema drops a column the API cannot sort by.
      return TodosSearchSchema.parse({ ...fromStart, sort: chosen.id, order: chosen.desc ? "desc" : "asc" });
    }
    case "globalFilter":
      return { ...fromStart, text: change.value };
    case "columnFilters":
      return { ...fromStart, done: toDone(change.value) };
  }
}

/** The address after a change in the table: what it reads, without what is the same without it. */
export function withGridChange(search: TodosSearch, change: TodoGridChange): TodosSearch {
  return withoutDefaults(TodosSearchSchema.parse(applyChange(search, change)));
}

/** Whether two addresses are the same, so that writing the second changes nothing. */
export function isSameSearch(one: TodosSearch, other: TodosSearch): boolean {
  return JSON.stringify(withoutDefaults(one)) === JSON.stringify(withoutDefaults(other));
}

/**
 * The todos a bulk action is for, as they are on screen, or `null` for every todo that matches: the actions work on the
 * todos the page has, so the table does not offer them for all that match.
 */
export function todosOfTarget(target: GridRecordTarget, shown: readonly Todo[]): readonly Todo[] | null {
  if (target.kind !== "rows") return null;
  const ids = new Set(target.rowIds);
  return shown.filter(({ id }): boolean => ids.has(id));
}
