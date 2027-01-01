import type { GridQuery } from "@repo/contracts";
import { routeHead } from "@repo/seo";
import { gridUrlParamNames } from "@repo/ui-kit-logic";
import { createFileRoute, Link } from "@tanstack/react-router";
import type { ReactElement } from "react";

import { StreamedApiHealth } from "../components/shared/api-health";
import { requireSignedIn } from "../features/auth";
import { loadTodosPage, todoGridQueryOf, TodosScreen, TodosSearchSchema } from "../features/todos";
import { gridUrlParamsOf, useGridUrlState } from "../lib/grid-url-state";
import { todosPage } from "../lib/pages";
import { SITE } from "../lib/site";

/** The grid's parameters of the address. */
const GRID_PARAMS = gridUrlParamNames();

export const Route = createFileRoute("/todos")({
  validateSearch: TodosSearchSchema,
  // The query the grid sends first, read from the address as the grid reads it, so a shared link is rendered on the
  // server with its rows, and the browser loads nothing again.
  loaderDeps: ({ search }): { readonly gridQuery: GridQuery } => ({
    gridQuery: todoGridQueryOf(gridUrlParamsOf(search, GRID_PARAMS)),
  }),
  beforeLoad: requireSignedIn,
  // `cause` is "stay" when only the address's query changed.
  loader: ({ context: { client }, deps, cause }): Promise<void> =>
    loadTodosPage({ client, gridQuery: deps.gridQuery, isOpening: cause !== "stay" }),
  head: () => routeHead(SITE, todosPage()),
  component: Todos,
});

/** The todos demo. Its query is in the address, so that a filtered list can be shared and survives a reload. */
function Todos(): ReactElement {
  const address = useGridUrlState(GRID_PARAMS);

  return (
    <main className="mx-auto flex min-h-svh w-full max-w-6xl flex-col gap-6 p-4 sm:p-6">
      <Link to="/" className="self-start text-sm text-muted-foreground underline underline-offset-4">
        Home
      </Link>
      <TodosScreen address={address} />
      <StreamedApiHealth />
    </main>
  );
}
