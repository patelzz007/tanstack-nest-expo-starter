import { routeHead } from "@repo/seo";
import { createFileRoute } from "@tanstack/react-router";
import type { ReactElement } from "react";

import { AccountScreen } from "../../features/auth";
import { accountPage } from "../../lib/pages";
import { SITE } from "../../lib/site";

export const Route = createFileRoute("/account/")({
  head: () => routeHead(SITE, accountPage()),
  component: Profile,
});

/** The account screen, for the session the account route's guard read. */
function Profile(): ReactElement {
  const { user } = Route.useRouteContext({ select: (context) => context.account });

  return <AccountScreen user={user} />;
}
