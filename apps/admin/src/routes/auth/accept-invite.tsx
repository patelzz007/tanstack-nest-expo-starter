import { routeHead } from "@repo/seo";
import { createFileRoute } from "@tanstack/react-router";
import type { ReactElement } from "react";

import { AcceptInviteScreen, loadInvite, TokenSearchSchema } from "../../features/auth";
import { acceptInvitePage, withoutReferrer } from "../../lib/pages";
import { SITE } from "../../lib/site";

export const Route = createFileRoute("/auth/accept-invite")({
  validateSearch: TokenSearchSchema,
  loaderDeps: ({ search }) => ({ token: search.token }),
  // Read on the server too, so that the page arrives saying whose invitation it is, or that it has expired.
  loader: loadInvite,
  // The address carries the invitation's token, which no other site should see.
  head: () => withoutReferrer(routeHead(SITE, acceptInvitePage())),
  component: AcceptInvite,
});

/** The accept-invitation screen, for the invitation the loader read and the page to return to from the address. */
function AcceptInvite(): ReactElement {
  const { returnTo } = Route.useSearch();

  return <AcceptInviteScreen visit={Route.useLoaderData()} returnTo={returnTo} />;
}
