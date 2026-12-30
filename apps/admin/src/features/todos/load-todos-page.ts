import type { AdminClient } from "@repo/query/admin";

import { ACTIVITY_INPUT } from "./model/admin-queries";
import { todoPageOptions } from "./model/todo-queries";
import { DEFAULT_TAB, toPageRequest, type TodosSearch } from "./todos-search";

/** What a route knows when the todos page is opened, or its address changes. */
export interface TodosPageRequest {
  readonly client: AdminClient;
  /** The tab, search, filter, order and page in the address. */
  readonly filters: TodosSearch;
  /** False when the page is already open: then the previous results stay on screen while the new ones load. */
  readonly isOpening: boolean;
}

/** Fetches what the open tab shows, besides the numbers that every tab needs. The first tab ends with the latest activity. */
async function prefetchTab({ api, adminApi, queryClient }: AdminClient, filters: TodosSearch): Promise<void> {
  switch (filters.tab ?? DEFAULT_TAB) {
    case "overview":
    case "activity":
      return queryClient.prefetchInfiniteQuery(adminApi.activity.infiniteQueryOptions(ACTIVITY_INPUT));
    case "todos":
      return queryClient.prefetchQuery(todoPageOptions(api, toPageRequest(filters)));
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
export async function loadTodosPage({ client, filters, isOpening }: TodosPageRequest): Promise<void> {
  const { api, queryClient } = client;

  void queryClient.prefetchQuery(api.health.check.queryOptions({}, { batch: false }));

  const data = [queryClient.prefetchQuery(client.adminApi.overview.queryOptions()), prefetchTab(client, filters)];
  if (isOpening) await Promise.all(data);
}
