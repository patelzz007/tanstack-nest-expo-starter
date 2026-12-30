// The admin queries of the todos feature: the overview, the activity, the trash, and every todo that matches. Screens
// call these and never `@repo/query`.
import {
  compareTodosBy,
  DEFAULT_TODO_ORDER,
  DEFAULT_TODO_SORT,
  MAX_PAGE_SIZE,
  type SortOrder,
  type Todo,
  type TodoFilters,
  type TodoSort,
} from "@repo/contracts";
import type { Activity, TodoOverview, TrashedTodo } from "@repo/contracts/admin";
import { type Api, joinPages, type PagesResult, type ReadResult } from "@repo/query";
import { adminApi } from "@repo/query/admin";

/** The numbers about all todos, as a screen gets them. */
export type OverviewResult = ReadResult<TodoOverview>;
/** What happened to the todos, as a screen gets it, with the way to older entries. */
export type ActivityResult = PagesResult<Activity[]>;
/** The deleted todos, as a screen gets them, with the way to older ones. */
export type TrashResult = PagesResult<TrashedTodo[]>;
/** The part of a list that a button for more needs. */
export type { NextPage } from "@repo/query";

/** What `useActivity` asks for. A route loader has to ask for the same: 20 entries at a time. */
export const ACTIVITY_INPUT = { query: { limit: 20 } };

/** The numbers about all todos. */
export function useOverview(): OverviewResult {
  return adminApi.overview.useQuery();
}

/** What happened to the todos, the newest first, as far back as was asked for. */
export function useActivity(): ActivityResult {
  return adminApi.activity.useInfiniteQuery(ACTIVITY_INPUT, { select: joinPages });
}

/** The deleted todos, the latest first, as far back as was asked for. */
export function useTrash(): TrashResult {
  return adminApi.trash.useInfiniteQuery({}, { select: joinPages });
}

/** Which todos to fetch, and how to sort them. */
export interface MatchingTodosRequest {
  readonly filters: TodoFilters;
  readonly sort?: TodoSort | undefined;
  readonly order?: SortOrder | undefined;
}

/**
 * Fetches every todo that matches the filters, past the cache. It reads by cursor and sorts afterwards: with numbered
 * pages, a todo could be skipped or repeated when someone adds or deletes one in between.
 */
export async function fetchMatchingTodos(api: Api, { filters, sort, order }: MatchingTodosRequest): Promise<Todo[]> {
  const todos: Todo[] = [];
  let cursor: string | undefined;

  do {
    const query = { limit: MAX_PAGE_SIZE, cursor };
    // One page after the other, because each says where the next begins. The API holds a limited number of todos.
    const { data, meta } = await api.todos.search.call({ query, body: filters });
    todos.push(...data);
    cursor = meta.nextCursor ?? undefined;
  } while (cursor !== undefined);

  return todos.toSorted(compareTodosBy(sort ?? DEFAULT_TODO_SORT, order ?? DEFAULT_TODO_ORDER));
}
