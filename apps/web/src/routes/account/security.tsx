import type { Passkey } from "@repo/contracts";
import { routeHead } from "@repo/seo";
import { createFileRoute } from "@tanstack/react-router";
import type { ReactElement } from "react";

import { AccountSecurityScreen, readPasskeys } from "../../features/auth";
import { securityPage } from "../../lib/pages";
import { SITE } from "../../lib/site";

export const Route = createFileRoute("/account/security")({
  // Read on the server too, so the list is in the HTML; read again whenever a passkey is added or removed.
  loader: ({ context }): Promise<Passkey[]> => readPasskeys(context),
  head: () => routeHead(SITE, securityPage()),
  component: Security,
});

/** The security screen, for the session the account route's guard read and the passkeys the loader read. */
function Security(): ReactElement {
  const { user } = Route.useRouteContext({ select: (context) => context.account });

  return <AccountSecurityScreen user={user} passkeys={Route.useLoaderData()} />;
}
