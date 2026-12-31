import { routeHead } from "@repo/seo";
import { createFileRoute } from "@tanstack/react-router";
import type { ReactElement } from "react";

import { ForgotPasswordScreen, ForgotPasswordSearchSchema, requireNoAdmin } from "../../features/auth";
import { forgotPasswordPage } from "../../lib/pages";
import { SITE } from "../../lib/site";

export const Route = createFileRoute("/auth/forgot-password")({
  validateSearch: ForgotPasswordSearchSchema,
  beforeLoad: requireNoAdmin,
  head: () => routeHead(SITE, forgotPasswordPage()),
  component: ForgotPassword,
});

/** The forgot-password screen, with the address a link went to and the page to return to from the address bar. */
function ForgotPassword(): ReactElement {
  const { email, returnTo } = Route.useSearch();

  return <ForgotPasswordScreen email={email} returnTo={returnTo} />;
}
