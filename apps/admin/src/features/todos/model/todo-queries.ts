import type { Page, SortOrder, Todo, TodoFilters, TodoSort } from "@repo/contracts";
import {
  type Api,
  type QueryResultOptions,
  type RequestError,
  type SubscriptionStatus,
  useApi,
  useApiClient,
  useSubscription,
} from "@repo/query";
import { useAdminClient } from "@repo/query/admin";
import {
  keepPreviousData,
  type Mutation,
  notifyManager,
  type QueryClient,
  type QueryKey,
  useQuery,
  type UseQueryResult,
} from "@tanstack/react-query";
import { useCallback, useEffect, useRef, useSyncExternalStore } from "react";

import { applyTodoChange } from "./todo-cache";

/** Leaves out filters that do not narrow anything, so that an empty search box means the ordinary list. */
function activeFilters({ text, done }: TodoFilters): TodoFilters | undefined {
  const wanted = text?.trim();
  if (!wanted && done === undefined) return undefined;

  return { ...(wanted ? { text: wanted } : {}), ...(done === undefined ? {} : { done }) };
}

/** One numbered page of the todos, in an order of choice. */
export interface TodoPageRequest {
  readonly filters: TodoFilters;
  /** Counts from 1. A number past the end gives the last page. */
  readonly page: number;
  readonly limit: number;
  /** Left out, the todos come in the API's own order: the newest first. */
  readonly sort?: TodoSort | undefined;
  readonly order?: SortOrder | undefined;
}

/**
 * The options behind `useTodoPage`, for a route loader. Without filters it reads the list, and with filters it searches,
 * which are two endpoints with the same answer.
 */
export function todoPageOptions(
  api: Api,
  { filters, page, limit, sort, order }: TodoPageRequest,
): QueryResultOptions<Api["todos"]["list"]["endpoint"], Page<Todo>> {
  const active = activeFilters(filters);
  const query = { page, limit, sort, order };
  // The page before stays on screen while the next one loads.
  const options = { placeholderData: keepPreviousData };

  return active === undefined
    ? api.todos.list.queryOptions({ query }, options)
    : api.todos.search.queryOptions({ query, body: active }, options);
}

/** One numbered page of the todos that match the filters, for a table. */
export function useTodoPage(request: TodoPageRequest): UseQueryResult<Page<Todo>, RequestError> {
  return useQuery(todoPageOptions(useApi(), request));
}

/** Finds a todo on the pages that are cached. */
function findCachedTodo(queryClient: QueryClient, api: Api, id: string): Todo | undefined {
  return [api.todos.list.pathKey(), api.todos.search.pathKey()]
    .flatMap((queryKey): [QueryKey, Page<Todo> | undefined][] => queryClient.getQueriesData<Page<Todo>>({ queryKey }))
    .flatMap(([, page]): Todo[] => page?.data ?? [])
    .find((todo): boolean => todo.id === id);
}

/** One todo. Until it is fetched, it is shown as the table has it. */
export function useTodo(id: string): UseQueryResult<Todo, RequestError> {
  const { api, queryClient } = useApiClient();

  return useQuery({
    ...api.todos.byId.queryOptions({ params: { id } }),
    placeholderData: (): Todo | undefined => findCachedTodo(queryClient, api, id),
  });
}

/**
 * Whether a todo is locked now, for a dialog that was opened with the todo as it was then. It follows the pages that are
 * cached, which the live stream keeps up to date, and fetches nothing.
 */
export function useIsLocked({ id, locked = false }: Todo): boolean {
  const { api, queryClient } = useApiClient();
  const subscribe = useCallback(
    (onChange: () => void): (() => void) => queryClient.getQueryCache().subscribe(notifyManager.batchCalls(onChange)),
    [queryClient],
  );
  const read = (): boolean => findCachedTodo(queryClient, api, id)?.locked ?? locked;

  return useSyncExternalStore(subscribe, read, read);
}

/** How long to collect the changes of others before the pages are fetched again. */
const REFRESH_PAUSE_MS = 250;

/**
 * Fetches the page on screen again, once for all calls of a short time. An event says what became of one todo, but not
 * what that does to a sorted page: which todo moves onto it, or how many now match. Nor does it say what it does to the
 * overview, the activity and the trash. Of these only what is on screen is fetched now.
 */
function useRefreshPages(): () => void {
  const { api, adminApi, queryClient } = useAdminClient();
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const lastCallAt = useRef(0);
  useEffect(
    (): (() => void) => (): void => {
      clearTimeout(timer.current);
      timer.current = undefined;
    },
    [],
  );

  /** Whether a change of our own makes this needless: once the last of them is done, everything is fetched again anyway. */
  const isCovered = (isOwn: (mutation: Mutation) => boolean): boolean =>
    [api.todos.pathKey(), adminApi.pathKey()].some((mutationKey): boolean =>
      queryClient.getMutationCache().findAll({ mutationKey }).some(isOwn),
    );

  return (): void => {
    if (isCovered(({ state }): boolean => state.status === "pending")) return;

    lastCallAt.current = Date.now();
    // Not started anew by each call, or a busy list would never be fetched.
    timer.current ??= setTimeout((): void => {
      timer.current = undefined;
      if (isCovered(({ state }): boolean => state.submittedAt >= lastCallAt.current)) return;
      void queryClient.invalidateQueries({ queryKey: api.todos.list.pathKey() });
      void queryClient.invalidateQueries({ queryKey: api.todos.search.pathKey() });
      void queryClient.invalidateQueries({ queryKey: adminApi.pathKey() });
    }, REFRESH_PAUSE_MS);
  };
}

/** Keeps the cached todos and what the admin sees of them up to date with what others change. Use it once, on the screen that shows them. */
export function useLiveTodos(): { readonly status: SubscriptionStatus } {
  const { api, writeServerData } = useApiClient();
  const refreshPages = useRefreshPages();

  return useSubscription(
    api.todos.changes.subscriptionOptions(
      {},
      {
        onData: (change): void => {
          writeServerData((cache): void => applyTodoChange(cache, api, change));
          refreshPages();
        },
      },
    ),
  );
}
