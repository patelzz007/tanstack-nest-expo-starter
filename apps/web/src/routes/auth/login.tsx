import { routeHead } from "@repo/seo";
import { createFileRoute } from "@tanstack/react-router";
import type { ReactElement } from "react";

import { AuthHeading } from "../../features/auth/auth-page";
import { signInPage } from "../../lib/pages";
import { SITE } from "../../lib/site";

export const Route = createFileRoute("/auth/login")({
  head: () => routeHead(SITE, signInPage()),
  component: SignIn,
});

/** The sign-in page. */
function SignIn(): ReactElement {
  return <AuthHeading title="Sign in" description="Welcome back. Sign in to continue." />;
}
