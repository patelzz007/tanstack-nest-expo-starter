import { routeHead } from "@repo/seo";
import { createFileRoute } from "@tanstack/react-router";
import type { ReactElement } from "react";

import { AuthSearchSchema, NoAccessScreen, requireRefusedAccount } from "../../features/auth";
import { noAccessPage } from "../../lib/pages";
import { SITE } from "../../lib/site";

export const Route = createFileRoute("/auth/no-access")({
  validateSearch: AuthSearchSchema,
  beforeLoad: (input) => requireRefusedAccount(input, input.search.returnTo),
  head: () => routeHead(SITE, noAccessPage()),
  component: NoAccessPage,
});

/** Where an account without the admin role lands when it opens an admin page. */
function NoAccessPage(): ReactElement {
  const { account } = Route.useRouteContext();
  const { returnTo } = Route.useSearch();

  return <NoAccessScreen email={account.email} returnTo={returnTo} />;
}
