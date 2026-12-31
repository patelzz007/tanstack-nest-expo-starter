import { routeHead } from "@repo/seo";
import { createFileRoute } from "@tanstack/react-router";
import type { ReactElement } from "react";

import { EmailLinkSearchSchema, VerifyEmailScreen } from "../../features/auth";
import { authPage, withoutReferrer } from "../../lib/pages";
import { SITE } from "../../lib/site";

// Open to anyone: the link in the email is what proves the address, signed in or not.
export const Route = createFileRoute("/auth/verify-email")({
  validateSearch: EmailLinkSearchSchema,
  head: () => withoutReferrer(routeHead(SITE, authPage("/auth/verify-email", "Verify your email"))),
  component: VerifyEmail,
});

/** The verify-email screen, for the address or the token in the address bar. */
function VerifyEmail(): ReactElement {
  return <VerifyEmailScreen search={Route.useSearch()} />;
}
