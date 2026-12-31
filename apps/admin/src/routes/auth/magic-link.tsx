import { routeHead } from "@repo/seo";
import { createFileRoute, redirect } from "@tanstack/react-router";
import type { ReactElement } from "react";

import { MagicLinkScreen, MagicLinkSearchSchema } from "../../features/auth";
import { magicLinkPage, withoutReferrer } from "../../lib/pages";
import { SITE } from "../../lib/site";

export const Route = createFileRoute("/auth/magic-link")({
  validateSearch: MagicLinkSearchSchema,
  // Without a link to open or an address one went to, there is nothing to show here.
  beforeLoad: ({ search }): void => {
    if (search.token === undefined && search.email === undefined) {
      throw redirect({ to: "/auth/login", search: { returnTo: search.returnTo }, replace: true });
    }
  },
  // The address carries the link's token, which no other site should see.
  head: () => withoutReferrer(routeHead(SITE, magicLinkPage())),
  component: MagicLink,
});

/** The magic-link screen, for the token or address in the address bar and whoever is signed in already. */
function MagicLink(): ReactElement {
  const { token, email, returnTo } = Route.useSearch();
  const signedInAs = Route.useRouteContext({ select: (context): string | undefined => context.session?.user.email });

  return <MagicLinkScreen token={token} email={email} returnTo={returnTo} signedInAs={signedInAs} />;
}
