import { routeHead } from "@repo/seo";
import { buttonVariants } from "@repo/ui/components/button";
import { createFileRoute, Link } from "@tanstack/react-router";
import type { ReactElement } from "react";

import { ApiHealth } from "../components/shared/api-health";
import { requireAdmin } from "../features/auth/guards";
import { homePage } from "../lib/pages";
import { SITE } from "../lib/site";

export const Route = createFileRoute("/")({
  beforeLoad: requireAdmin,
  // Awaited, so that the status is in the HTML. An API that is down does not keep the page from rendering.
  loader: ({ context: { client } }): Promise<void> => client.queryClient.prefetchQuery(client.api.health.check.queryOptions()),
  head: () => routeHead(SITE, homePage()),
  component: Home,
});

/** The landing page, which shows whether the API answered. */
function Home(): ReactElement {
  return (
    <main className="flex min-h-svh flex-col items-start gap-4 p-6">
      <h1 className="text-2xl font-semibold">Admin</h1>
      <ApiHealth />
      <div className="flex flex-wrap gap-3">
        <Link to="/components" className={buttonVariants()}>
          Browse components
        </Link>
        <Link to="/todos" className={buttonVariants({ variant: "outline" })}>
          Open the todos
        </Link>
        <Link to="/account" className={buttonVariants({ variant: "ghost" })}>
          Your account
        </Link>
      </div>
    </main>
  );
}
