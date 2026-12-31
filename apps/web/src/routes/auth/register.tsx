import { routeHead } from "@repo/seo";
import { createFileRoute } from "@tanstack/react-router";
import type { ReactElement } from "react";

import { RegisterScreen, requireSignedOut } from "../../features/auth";
import { registerPage } from "../../lib/pages";
import { SITE } from "../../lib/site";

export const Route = createFileRoute("/auth/register")({
  beforeLoad: requireSignedOut,
  head: () => routeHead(SITE, registerPage()),
  component: Register,
});

/** The register screen, with the page to return to from the address. */
function Register(): ReactElement {
  const { returnTo } = Route.useSearch();

  return <RegisterScreen returnTo={returnTo} />;
}
