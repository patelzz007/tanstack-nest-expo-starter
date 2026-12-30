import { routeHead } from "@repo/seo";
import { createFileRoute } from "@tanstack/react-router";
import type { ReactElement } from "react";

import { AuthSearchSchema } from "../../features/auth/auth-search";
import { requireRefusedAccount } from "../../features/auth/guards";
import { NoAccess } from "../../features/auth/no-access";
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

  return <NoAccess email={account.email} returnTo={returnTo} />;
}
