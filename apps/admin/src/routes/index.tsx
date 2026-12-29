import { routeHead } from "@repo/seo";
import { Button } from "@repo/ui/components/button";
import { createFileRoute, Link } from "@tanstack/react-router";
import type { ReactElement } from "react";

import { homePage } from "../lib/pages";
import { SITE } from "../lib/site";
import { getHealth } from "../server/health";

export const Route = createFileRoute("/")({
  loader: () => getHealth(),
  head: () => routeHead(SITE, homePage()),
  component: Home,
});

/** The landing page, which shows whether the API answered. */
function Home(): ReactElement {
  const health = Route.useLoaderData();

  return (
    <main className="flex min-h-svh flex-col items-start gap-4 p-6">
      <h1 className="text-2xl font-semibold">Admin</h1>
      <p className="text-muted-foreground">API status: {health?.status ?? "unreachable"}</p>
      <Button nativeButton={false} render={<Link to="/components" />}>
        Browse components
      </Button>
    </main>
  );
}
