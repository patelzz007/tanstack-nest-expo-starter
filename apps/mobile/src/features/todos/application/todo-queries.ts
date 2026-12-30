// The queries of the todos feature: what its screens read, and what they work out from it. Screens call these and never
// `@repo/query`. The cache, stored on the phone, only holds what the API last said; the API stays the source of truth.
import type { Todo, TodoFilters } from "@repo/contracts";
import {
  api,
  type ApiClient,
  joinPages,
  type PagesResult,
  type ReadResult,
  type SubscriptionState,
  type SubscriptionStatus,
  useApiClient,
  useApiInfiniteQuery,
} from "@repo/query";
import { useOnline } from "@repo/query/offline";

import { applyTodoChange } from "./todo-cache";

/** The todos as a screen gets them: all pages that were loaded, the error, and the way to the next page. */
export type TodosResult = PagesResult<Todo[]>;

/** One todo as a screen gets it. */
export type TodoResult = ReadResult<Todo>;

/** Whether the screen follows what others change. */
export type LiveTodosStatus = SubscriptionStatus;

/**
 * Whether the phone is online, which decides whether a screen offers to load what it does not have, or says that what it
 * shows was stored.
 */
export function useIsOnline(): boolean {
  return useOnline();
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
export function useTodos(filters: TodoFilters): TodosResult {
  const active = activeFilters(filters);
  // While typing, the results of the previous text stay on screen instead of a loading state.
  const options = { select: joinPages<Todo>, keepPrevious: true };

  return useApiInfiniteQuery(({ todos }) =>
    active === undefined
      ? todos.list.infiniteQueryOptions({}, options)
      : todos.search.infiniteQueryOptions({ body: active }, options),
  );
}

/** Finds a todo in the lists that are cached. */
function findCachedTodo(client: ApiClient, id: string): Todo | undefined {
  const { list, search } = client.api.todos;

  return [...client.cachedOutputs(list), ...client.cachedOutputs(search)]
    .flatMap(({ data }): Todo[] => data)
    .find((todo): boolean => todo.id === id);
}

/** One todo. Until it is fetched, and for as long as the phone is offline, it is shown as a list last had it. */
export function useTodo(id: string): TodoResult {
  const client = useApiClient();

  return api.todos.byId.useQuery({ params: { id } }, { placeholderData: (): Todo | undefined => findCachedTodo(client, id) });
}

/** Keeps the cached todos up to date with what others change. Use it once, on the screen that shows them. */
export function useLiveTodos(): SubscriptionState {
  const client = useApiClient();

  return api.todos.changes.useSubscription(
    {},
    { onData: (change): void => client.writeServerData((cache): void => applyTodoChange(cache, client.api, change)) },
  );
}
