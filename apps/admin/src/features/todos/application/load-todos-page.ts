// The queries a route starts before the todos page renders.
import type { AdminClient } from "@repo/query/admin";

import { ACTIVITY_INPUT } from "./admin-queries";
import { todoPageOptions, type TodoPageRequest } from "./todo-queries";

/** The parts of the page. Each reads something of its own. */
export type TodosPagePart = "overview" | "todos" | "activity" | "trash";

/** What a route knows when the todos page is opened, or its address changes. */
export interface TodosPageRequest {
  readonly client: AdminClient;
  /** The part that is open. */
  readonly part: TodosPagePart;
  /** The page of todos that the address asks for: its search, filter, order and number. Read when `part` is "todos". */
  readonly page: TodoPageRequest;
  /** False when the page is already open: then the previous results stay on screen while the new ones load. */
  readonly isOpening: boolean;
}

/** Fetches what the open part shows, besides the numbers that every part needs. The overview ends with the latest activity. */
async function prefetchPart({ client: { api, adminApi, queryClient }, part, page }: TodosPageRequest): Promise<void> {
  switch (part) {
    case "overview":
    case "activity":
      return queryClient.prefetchInfiniteQuery(adminApi.activity.infiniteQueryOptions(ACTIVITY_INPUT));
    case "todos":
      return queryClient.prefetchQuery(todoPageOptions(api, page));
    case "trash":
      return queryClient.prefetchInfiniteQuery(adminApi.trash.infiniteQueryOptions());
  }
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
export async function loadTodosPage(request: TodosPageRequest): Promise<void> {
  const { client, isOpening } = request;
  const { api, queryClient } = client;

  void queryClient.prefetchQuery(api.health.check.queryOptions({}, { batch: false }));

  const data = [queryClient.prefetchQuery(client.adminApi.overview.queryOptions()), prefetchPart(request)];
  if (isOpening) await Promise.all(data);
}
