import { routeHead } from "@repo/seo";
import { createFileRoute } from "@tanstack/react-router";
import type { ReactElement } from "react";

import { ResetPasswordScreen, TokenSearchSchema } from "../../features/auth";
import { resetPasswordPage, withoutReferrer } from "../../lib/pages";
import { SITE } from "../../lib/site";

export const Route = createFileRoute("/auth/reset-password")({
  validateSearch: TokenSearchSchema,
  // The address carries the link's token, which no other site should see.
  head: () => withoutReferrer(routeHead(SITE, resetPasswordPage())),
  component: ResetPassword,
});

/** The reset-password screen, for the link's token and the page to return to from the address. */
function ResetPassword(): ReactElement {
  const { token, returnTo } = Route.useSearch();

  return <ResetPasswordScreen token={token} returnTo={returnTo} />;
}
