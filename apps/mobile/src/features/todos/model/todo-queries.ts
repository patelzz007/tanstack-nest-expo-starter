import type { Page, Todo, TodoFilters } from "@repo/contracts";
import { type Api, type RequestError, type SubscriptionStatus, useApi, useApiClient, useSubscription } from "@repo/query";
import {
  type InfiniteData,
  keepPreviousData,
  type QueryClient,
  type QueryKey,
  useInfiniteQuery,
  type UseInfiniteQueryResult,
  useQuery,
  type UseQueryResult,
} from "@tanstack/react-query";

import { applyTodoChange } from "./todo-cache";

/** Joins the pages of a list. */
function joinPages(list: InfiniteData<Page<Todo>>): Todo[] {
  return list.pages.flatMap(({ data }): Todo[] => data);
}

/** Leaves out filters that do not narrow anything, so that an empty search box means the ordinary list. */
function activeFilters({ text, done }: TodoFilters): TodoFilters | undefined {
  const wanted = text?.trim();
  if (!wanted && done === undefined) return undefined;

  return { ...(wanted ? { text: wanted } : {}), ...(done === undefined ? {} : { done }) };
}

/**
 * The todos that match the filters, page by page. `data` holds all pages that were loaded, as one array. Without filters
 * it reads the list, and with filters it searches, which are two endpoints with the same answer.
 */
export function useTodos(filters: TodoFilters): UseInfiniteQueryResult<Todo[], RequestError> {
  const api = useApi();
  const active = activeFilters(filters);
  // While typing, the results of the previous text stay on screen instead of a loading state.
  const options = { select: joinPages, placeholderData: keepPreviousData };

  return useInfiniteQuery(
    active === undefined
      ? api.todos.list.infiniteQueryOptions({}, options)
      : api.todos.search.infiniteQueryOptions({ body: active }, options),
  );
}

/** Finds a todo in the lists that are cached. */
function findCachedTodo(queryClient: QueryClient, api: Api, id: string): Todo | undefined {
  return [api.todos.list.pathKey(), api.todos.search.pathKey()]
    .flatMap((queryKey): [QueryKey, InfiniteData<Page<Todo>> | undefined][] =>
      queryClient.getQueriesData<InfiniteData<Page<Todo>>>({ queryKey }),
    )
    .flatMap(([, list]): Todo[] => (list === undefined ? [] : joinPages(list)))
    .find((todo): boolean => todo.id === id);
}

/** One todo. Until it is fetched, and for as long as the phone is offline, it is shown as a list last had it. */
export function useTodo(id: string): UseQueryResult<Todo, RequestError> {
  const { api, queryClient } = useApiClient();

  return useQuery({
    ...api.todos.byId.queryOptions({ params: { id } }),
    placeholderData: (): Todo | undefined => findCachedTodo(queryClient, api, id),
  });
}

/** Keeps the cached todos up to date with what others change. Use it once, on the screen that shows them. */
export function useLiveTodos(): { readonly status: SubscriptionStatus } {
  const { api, writeServerData } = useApiClient();

  return useSubscription(
    api.todos.changes.subscriptionOptions(
      {},
      { onData: (change): void => writeServerData((cache): void => applyTodoChange(cache, api, change)) },
    ),
  );
}
