import { routeHead } from "@repo/seo";
import { createFileRoute } from "@tanstack/react-router";
import type { ReactElement } from "react";

import { ResetPasswordScreen, TokenSearchSchema } from "../../features/auth";
import { authPage, withoutReferrer } from "../../lib/pages";
import { SITE } from "../../lib/site";

// Opened from the reset email, signed in or not: the link is what proves who it is for.
export const Route = createFileRoute("/auth/reset-password")({
  validateSearch: TokenSearchSchema,
  head: () => withoutReferrer(routeHead(SITE, authPage("/auth/reset-password", "Choose a new password"))),
  component: ResetPassword,
});

/** The reset-password screen, for the link's token in the address. */
function ResetPassword(): ReactElement {
  const { token, returnTo } = Route.useSearch();

  return <ResetPasswordScreen token={token} returnTo={returnTo} />;
}
