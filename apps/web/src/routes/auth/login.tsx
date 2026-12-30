import { routeHead } from "@repo/seo";
import { createFileRoute } from "@tanstack/react-router";
import type { ReactElement } from "react";

import { signInPage } from "../../lib/pages";
import { SITE } from "../../lib/site";

export const Route = createFileRoute("/auth/login")({
  head: () => routeHead(SITE, signInPage()),
  component: SignIn,
});

/** The sign-in page. */
function SignIn(): ReactElement {
  return (
    <main className="flex min-h-svh flex-col items-start gap-4 p-6">
      <h1 className="text-2xl font-semibold">Sign in</h1>
    </main>
  );
}
