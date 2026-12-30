import { routeHead } from "@repo/seo";
import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { type ReactElement, useCallback } from "react";

import { StreamedApiHealth } from "../components/api-health";
import { requireSignedIn } from "../features/auth/route-guards";
import { loadTodosPage } from "../features/todos/application/load-todos-page";
import { toPageRequest, TodosSearchSchema } from "../features/todos/todos-search";
import { TodosView, type TodosViewProps } from "../features/todos/todos-view";
import { todosPage } from "../lib/pages";
import { SITE } from "../lib/site";

declare module "@tanstack/react-router" {
  interface HistoryState {
    /** Whether typing in the search box made this step of the history. More typing then changes it instead of adding one. */
    readonly isTyped?: boolean;
  }
}

export const Route = createFileRoute("/todos")({
  validateSearch: TodosSearchSchema,
  loaderDeps: ({ search }): TodosViewProps["filters"] => search,
  beforeLoad: requireSignedIn,
  // `cause` is "stay" when only the filters changed.
  loader: ({ context: { client }, deps, cause }): Promise<void> =>
    loadTodosPage({ client, page: toPageRequest(deps), isOpening: cause !== "stay" }),
  head: () => routeHead(SITE, todosPage()),
  component: Todos,
});

/** The todos demo. Its filters are in the address, so that a filtered list can be shared and survives a reload. */
function Todos(): ReactElement {
  const filters = Route.useSearch();
  const navigate = Route.useNavigate();
  const { history } = useRouter();
  const onFiltersChange = useCallback<TodosViewProps["onFiltersChange"]>(
    (search, isTyping): void => {
      const replace = isTyping && history.location.state.isTyped === true;
      void navigate({ search, state: { isTyped: isTyping }, replace, resetScroll: false });
    },
    [history, navigate],
  );

  return (
    <main className="mx-auto flex min-h-svh w-full max-w-6xl flex-col gap-6 p-4 sm:p-6">
      <Link to="/" className="self-start text-sm text-muted-foreground underline underline-offset-4">
        Home
      </Link>
      <TodosView filters={filters} onFiltersChange={onFiltersChange} />
      <StreamedApiHealth />
    </main>
  );
}
