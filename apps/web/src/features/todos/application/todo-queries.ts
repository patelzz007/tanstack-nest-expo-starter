// The queries of the todos feature: what its screens read, and what they work out from it. Screens call these and never
// `@repo/query`. The cache only holds what the API last said; the API stays the source of truth.
import type { Page, SortOrder, Todo, TodoFilters, TodoSort } from "@repo/contracts";
import {
  type Api,
  api,
  type ApiClient,
  type QueryResultOptions,
  type ReadResult,
  type SubscriptionState,
  type SubscriptionStatus,
  useApiClient,
  useApiQuery,
  useCached,
  useRefresh,
} from "@repo/query";

import { applyTodoChange } from "./todo-cache";

/** One page of the todos as a screen gets it: the todos, the error, and whether they are being fetched. */
export type TodoPageResult = ReadResult<Page<Todo>>;

/** Whether the screen follows what others change. */
export type LiveTodosStatus = SubscriptionStatus;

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
  { todos }: Api,
  { filters, page, limit, sort, order }: TodoPageRequest,
): QueryResultOptions<Api["todos"]["list"]["endpoint"], Page<Todo>> {
  const active = activeFilters(filters);
  const query = { page, limit, sort, order };
  // The page before stays on screen while the next one loads.
  const options = { keepPrevious: true };

  return active === undefined
    ? todos.list.queryOptions({ query }, options)
    : todos.search.queryOptions({ query, body: active }, options);
}

/** One numbered page of the todos that match the filters, for a table. */
export function useTodoPage(request: TodoPageRequest): TodoPageResult {
  return useApiQuery((calls) => todoPageOptions(calls, request));
}

/** Finds a todo on the pages that are cached: the grid's, and the lists'. */
function findCachedTodo(client: ApiClient, id: string): Todo | undefined {
  const { list, search } = client.api.todos;
  const onGrid = client.cachedOutputs(client.api.todoGrid.page).flatMap(({ rows }): Todo[] => [...rows]);

  return [
    ...onGrid,
    ...[...client.cachedOutputs(list), ...client.cachedOutputs(search)].flatMap(({ data }): Todo[] => data),
  ].find((todo): boolean => todo.id === id);
}

/** One todo. Until it is fetched, it is shown as the table has it. */
export function useTodo(id: string): ReadResult<Todo> {
  const client = useApiClient();

  return api.todos.byId.useQuery({ params: { id } }, { placeholderData: (): Todo | undefined => findCachedTodo(client, id) });
}

/**
 * Whether a todo is locked now, for a dialog that was opened with the todo as it was then. It follows the pages that are
 * cached, which the live stream keeps up to date, and fetches nothing.
 */
export function useIsLocked({ id, locked = false }: Todo): boolean {
  return useCached((client): boolean => findCachedTodo(client, id)?.locked ?? locked);
}

/**
 * Keeps the cached todos up to date with what others change. Use it once, on the screen that shows them. An event says
 * what became of one todo, but not what that does to a sorted page: which todo moves onto it, or how many now match.
 * `onChange` is told of each event, so the grid can read its page again.
 */
export function useLiveTodos(onChange: () => void = (): void => undefined): SubscriptionState {
  const client = useApiClient();
  const { list, search } = client.api.todos;
  const refresh = useRefresh([list, search]);

  return api.todos.changes.useSubscription(
    {},
    {
      onData: (change): void => {
        client.writeServerData((cache): void => applyTodoChange(cache, client.api, change));
        if (change.type !== "todos.changed.v1") {
          refresh();
          onChange();
        }
      },
    },
  );
}
