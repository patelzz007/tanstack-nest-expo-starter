import { routeHead } from "@repo/seo";
import { createFileRoute } from "@tanstack/react-router";

import { ShowcasePage } from "../../features/showcase/showcase-page";
import { componentsPage } from "../../lib/pages";
import { SITE } from "../../lib/site";

export const Route = createFileRoute("/components/")({ head: () => routeHead(SITE, componentsPage()), component: ShowcasePage });
