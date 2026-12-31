// The queries a route starts before the todos page renders.
import type { ApiClient } from "@repo/query";

import { todoPageOptions, type TodoPageRequest } from "./todo-queries";

/** What a route knows when the todos page is opened, or its address changes. */
export interface TodosPageRequest {
  readonly client: ApiClient;
  /** The page of todos that the address asks for: its search, filter, order and number. */
  readonly page: TodoPageRequest;
  /** False when the page is already open: then the previous results stay on screen while the new ones load. */
  readonly isOpening: boolean;
}

/**
 * Fetches the page's data ahead of rendering. How a query is treated here decides how it is rendered on the server:
 *
 * - Awaited: the page waits for it, so it is in the first HTML. For what the page is about.
 * - Started but not awaited: the page is sent without it, and the data follows in the same response. The component has
 *   to read it with `useSuspenseQuery` inside a `<Suspense>`. For what the page can do without. It must not share a
 *   batch with an awaited call, because all answers of a batch arrive together, with the slowest.
 * - Not mentioned: only the browser fetches it, when a component asks with `useQuery`. Here that is a single todo, which
 *   is fetched when its details are opened.
 *
 * The browser does not fetch again what the server has sent. Prefetching never throws: a query that failed is shown as
 * an error by the component that reads it.
 */
export async function loadTodosPage({ client, page, isOpening }: TodosPageRequest): Promise<void> {
  const { api, queryClient } = client;

  void queryClient.prefetchQuery(api.health.check.queryOptions({}, { batch: false }));

  const todos = queryClient.prefetchQuery(todoPageOptions(api, page));
  if (isOpening) await todos;
}
