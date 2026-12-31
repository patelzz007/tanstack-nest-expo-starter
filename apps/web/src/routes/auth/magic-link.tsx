import { routeHead } from "@repo/seo";
import { createFileRoute } from "@tanstack/react-router";
import type { ReactElement } from "react";

import { EmailLinkSearchSchema, MagicLinkScreen } from "../../features/auth";
import { authPage, withoutReferrer } from "../../lib/pages";
import { SITE } from "../../lib/site";

// Open to anyone: the link in the email signs in whoever opens it, so it works signed in or not.
export const Route = createFileRoute("/auth/magic-link")({
  validateSearch: EmailLinkSearchSchema,
  head: () => withoutReferrer(routeHead(SITE, authPage("/auth/magic-link", "Sign in with a link"))),
  component: MagicLink,
});

/** The magic-link screen, for the address or the token in the address bar. */
function MagicLink(): ReactElement {
  return <MagicLinkScreen search={Route.useSearch()} />;
}
