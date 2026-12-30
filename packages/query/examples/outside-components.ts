import type { Todo } from "@repo/contracts";
import { type ApiClient, RequestError } from "@repo/query";

/**
 * A route's loader. What it does with a query decides how the page is rendered on the server:
 * - awaited: it is in the first HTML
 * - started and not awaited: the page is sent without it, and it follows in the same response
 * - not mentioned: only the browser fetches it
 */
export async function loadTodoPage({ api, queryClient }: ApiClient, id: string): Promise<void> {
  // Not in one batch with the todo, because all answers of a batch arrive together.
  void queryClient.prefetchQuery(api.health.check.queryOptions({}, { batch: false }));
  await queryClient.prefetchQuery(api.todos.byId.queryOptions({ params: { id } }));
}

/** Reads without the cache, and tells "it does not exist" from every other failure. */
export async function findTodo({ api }: ApiClient, id: string): Promise<Todo | undefined> {
  try {
    return await api.todos.byId.call({ params: { id } });
  } catch (error) {
    if (error instanceof RequestError && error.code === "NOT_FOUND") return undefined;
    throw error;
  }
}

/** What to tell a person. `reason` says what happened, `code` says why the API refused. */
export function explain({ reason, code, message, requestId }: RequestError): string {
  if (reason === "offline") return "You are offline. Try again when you are connected.";
  if (code === "INTERNAL_ERROR") return `Something went wrong. Mention ${requestId} when you report it.`;
  return message;
}

/** Fetches all data of a resource again, wherever it is shown. A change does this by itself. */
export async function refreshTodos({ api, queryClient }: ApiClient): Promise<void> {
  await queryClient.invalidateQueries({ queryKey: api.todos.pathKey() });
}
