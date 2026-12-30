import {
  compareTodosBy,
  DEFAULT_TODO_ORDER,
  DEFAULT_TODO_SORT,
  MAX_PAGE_SIZE,
  type Page,
  type SortOrder,
  type Todo,
  type TodoFilters,
  type TodoSort,
} from "@repo/contracts";
import type { Activity, TodoOverview, TrashedTodo } from "@repo/contracts/admin";
import type { Api, InfiniteResultOptions, RequestError } from "@repo/query";
import { type AdminApi, useAdminApi } from "@repo/query/admin";
import {
  type InfiniteData,
  useInfiniteQuery,
  type UseInfiniteQueryResult,
  useQuery,
  type UseQueryResult,
} from "@tanstack/react-query";

/** How many entries of the activity log are fetched at a time. */
const ACTIVITY_PAGE_SIZE = 20;

/** The numbers about all todos. */
export function useOverview(): UseQueryResult<TodoOverview, RequestError> {
  return useQuery(useAdminApi().overview.queryOptions());
}

/** The items of every page that was fetched, in one list. */
function joinPages<TItem>({ pages }: InfiniteData<Page<TItem>>): TItem[] {
  return pages.flatMap(({ data }): TItem[] => data);
}

/** The options behind `useActivity`, for a route loader. */
export function activityOptions(adminApi: AdminApi): InfiniteResultOptions<AdminApi["activity"]["endpoint"], Activity[]> {
  return adminApi.activity.infiniteQueryOptions({ query: { limit: ACTIVITY_PAGE_SIZE } }, { select: joinPages });
}

/** What happened to the todos, the newest first, as far back as was asked for. */
export function useActivity(): UseInfiniteQueryResult<Activity[], RequestError> {
  return useInfiniteQuery(activityOptions(useAdminApi()));
}

/** The options behind `useTrash`, for a route loader. */
export function trashOptions(adminApi: AdminApi): InfiniteResultOptions<AdminApi["trash"]["endpoint"], TrashedTodo[]> {
  return adminApi.trash.infiniteQueryOptions({}, { select: joinPages });
}

/** The deleted todos, the latest first, as far back as was asked for. */
export function useTrash(): UseInfiniteQueryResult<TrashedTodo[], RequestError> {
  return useInfiniteQuery(trashOptions(useAdminApi()));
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
