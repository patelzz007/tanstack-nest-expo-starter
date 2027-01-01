// The queries of the todos feature: what its screens read, and what they work out from it. Screens call these and never
// `@repo/query`. The cache only holds what the API last said; the API stays the source of truth. The page reads the
// todos through the grid's ports (`todo-grid.ts`); these are the reads around it.
import type { Todo } from "@repo/contracts";
import {
  api,
  type ApiClient,
  type ReadResult,
  type SubscriptionState,
  type SubscriptionStatus,
  useApiClient,
  useCached,
  useRefresh,
} from "@repo/query";

import { applyTodoChange } from "./todo-cache";

/** Whether the screen follows what others change. */
export type LiveTodosStatus = SubscriptionStatus;

/** Finds a todo on the grid's cached pages. */
function findCachedTodo(client: ApiClient, id: string): Todo | undefined {
  return client
    .cachedOutputs(client.api.todoGrid.page)
    .flatMap(({ rows }): Todo[] => [...rows])
    .find((todo): boolean => todo.id === id);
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
 * So the grid's pages on screen are read again.
 */
export function useLiveTodos(): SubscriptionState {
  const client = useApiClient();
  const refresh = useRefresh([client.api.todoGrid]);

  return api.todos.changes.useSubscription(
    {},
    {
      onData: (change): void => {
        client.writeServerData((cache): void => applyTodoChange(cache, client.api, change));
        if (change.type !== "todos.changed.v1") refresh();
      },
    },
  );
}
