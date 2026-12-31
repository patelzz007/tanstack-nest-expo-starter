import { routeHead } from "@repo/seo";
import { createFileRoute } from "@tanstack/react-router";

import { ShowcaseIndexScreen } from "../../features/showcase";
import { componentsPage } from "../../lib/pages";
import { SITE } from "../../lib/site";

export const Route = createFileRoute("/components/")({
  head: () => routeHead(SITE, componentsPage()),
  component: ShowcaseIndexScreen,
});
