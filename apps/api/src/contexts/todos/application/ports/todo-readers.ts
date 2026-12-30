import type { Page, PageQuery, Todo, TodoFilters, TodoPageQuery } from "@repo/contracts";
import type { TodoOverview, TrashedTodo } from "@repo/contracts/admin";

/** The todos on the list, as the API publishes them, for the queries. */
export const TodoReader = Symbol("TodoReader");
export interface TodoReader {
  /** The todo with this ID, if there is one. */
  byId(id: string): Todo | undefined;
  /** One page of the todos that pass the filters: the numbered page that was asked for, or else the next by cursor. */
  page(filters: TodoFilters, query: TodoPageQuery): Page<Todo>;
}

/** The todos in the trash, for the queries. */
export const TrashReader = Symbol("TrashReader");
export interface TrashReader {
  /** One page of the trash, the latest deleted first. */
  page(query: PageQuery): Page<TrashedTodo>;
}

/** The numbers about the todos, for the admin overview. */
export const OverviewReader = Symbol("OverviewReader");
export interface OverviewReader {
  /** The numbers at this moment. */
  overview(): TodoOverview;
}
