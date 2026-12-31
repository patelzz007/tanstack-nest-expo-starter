import { lastPageNumber } from "@repo/contracts";
import type { DataTableQuery, DataTableQueryChange } from "@repo/ui/components/legacy/data-table";

import { toOrder, toPageRequest, type TodosSearch, TodosSearchSchema, withoutDefaults } from "../models/todos-search";

/** The filter of the table on whether a todo is done, and its two choices. */
export const STATUS_FILTER = { key: "status", toDo: "to-do", done: "done" };

/** The choice in the filter for what the address says. */
function toStatus(done: boolean | undefined): string | undefined {
  if (done === undefined) return undefined;
  return done ? STATUS_FILTER.done : STATUS_FILTER.toDo;
}

/**
 * The address in the terms of the table. A page past the end is the last page, as it is for the API. `typed` is what is
 * in the search box: the address has it without the spaces around it, and a space at the end may be the start of a word.
 */
export function toTableQuery(search: TodosSearch, total: number, typed: string): DataTableQuery {
  const { page, limit } = toPageRequest(search);
  const order = toOrder(search);
  const { text = "", done } = search;
  const status = toStatus(done);

  return {
    pageIndex: Math.min(page, lastPageNumber(total, limit)) - 1,
    pageSize: limit,
    sorting: order === undefined ? [] : [{ id: order.sort, desc: order.order === "desc" }],
    filters: status === undefined ? {} : { [STATUS_FILTER.key]: status },
    search: typed.trim() === text ? typed : text,
  };
}

/** What a change in the table does to the address. Whatever changes which todos are shown starts at the first page. */
function applyChange(search: TodosSearch, query: DataTableQuery, change: DataTableQueryChange): object {
  const fromStart = { ...search, page: undefined };

  switch (change.kind) {
    case "page":
      return { ...search, page: query.pageIndex + 1 };
    case "page-size":
      return { ...fromStart, size: query.pageSize };
    case "sorting": {
      // The API sorts by one column. When more are chosen, with the Shift key, the last one counts.
      const chosen = query.sorting.at(-1);
      if (chosen === undefined) return { ...fromStart, sort: undefined, order: undefined };
      return { ...fromStart, sort: chosen.id, order: chosen.desc ? "desc" : "asc" };
    }
    case "search":
      return { ...fromStart, text: query.search };
    case "filter":
      return { ...fromStart, done: change.value === null ? undefined : change.value === STATUS_FILTER.done };
    case "clear-filters":
      return { ...fromStart, text: undefined, done: undefined };
  }
}

/**
 * The address after a change in the table. Only what changed is taken from `query`: the table reports a search after a
 * pause in typing, together with everything else as it was when the typing began.
 */
export function withTableChange(search: TodosSearch, query: DataTableQuery, change: DataTableQueryChange): TodosSearch {
  return withoutDefaults(TodosSearchSchema.parse(applyChange(search, query, change)));
}
