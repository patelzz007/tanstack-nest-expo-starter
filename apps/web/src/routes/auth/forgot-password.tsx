import { routeHead } from "@repo/seo";
import { createFileRoute } from "@tanstack/react-router";
import type { ReactElement } from "react";

import { ForgotPasswordScreen, requireSignedOut } from "../../features/auth";
import { authPage } from "../../lib/pages";
import { SITE } from "../../lib/site";

export const Route = createFileRoute("/auth/forgot-password")({
  beforeLoad: requireSignedOut,
  head: () => routeHead(SITE, authPage("/auth/forgot-password", "Forgot your password?")),
  component: ForgotPassword,
});

/** The forgot-password screen, with the page to return to from the address. */
function ForgotPassword(): ReactElement {
  const { returnTo } = Route.useSearch();

  return <ForgotPasswordScreen returnTo={returnTo} />;
}
