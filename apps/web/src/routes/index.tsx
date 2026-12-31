import { routeHead } from "@repo/seo";
import { buttonVariants } from "@repo/ui/components/button";
import { createFileRoute, Link } from "@tanstack/react-router";
import type { ReactElement } from "react";

import { ApiHealth } from "../components/shared/api-health";
import { homePage } from "../lib/pages";
import { SITE } from "../lib/site";

export const Route = createFileRoute("/")({
  // Awaited, so that the status is in the HTML. An API that is down does not keep the page from rendering.
  loader: ({ context: { client } }): Promise<void> => client.queryClient.prefetchQuery(client.api.health.check.queryOptions()),
  head: () => routeHead(SITE, homePage()),
  component: Home,
});

/** "Account" for someone signed in, and "Sign in" for everyone else. */
function AccountLink(): ReactElement {
  const signedIn = Route.useRouteContext({ select: (context): boolean => context.session !== null });

  const className = buttonVariants({ variant: "outline" });

  return signedIn ? (
    <Link to="/account" className={className}>
      Account
    </Link>
  ) : (
    <Link to="/auth/login" className={className}>
      Sign in
    </Link>
  );
}

/** The landing page, which shows whether the API answered. Its buttons are links, since each opens another page. */
function Home(): ReactElement {
  return (
    <main className="flex min-h-svh flex-col items-start gap-4 p-6">
      <h1 className="text-2xl font-semibold">Web</h1>
      <ApiHealth />
      <div className="flex flex-wrap gap-2">
        <Link to="/todos" className={buttonVariants()}>
          Open the todos
        </Link>
        <AccountLink />
      </div>
    </main>
  );
}
