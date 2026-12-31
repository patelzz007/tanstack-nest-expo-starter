import { routeHead } from "@repo/seo";
import { createFileRoute } from "@tanstack/react-router";
import type { ReactElement } from "react";

import { AuthSearchSchema, requireNoAdmin, SignInScreen } from "../../features/auth";
import { signInPage } from "../../lib/pages";
import { SITE } from "../../lib/site";

export const Route = createFileRoute("/auth/login")({
  validateSearch: AuthSearchSchema,
  beforeLoad: requireNoAdmin,
  head: () => routeHead(SITE, signInPage()),
  component: SignIn,
});

/** The sign-in screen, with the page to return to from the address. */
function SignIn(): ReactElement {
  const { returnTo } = Route.useSearch();

  return <SignInScreen returnTo={returnTo} />;
}
