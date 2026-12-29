import { robotsTxt, textResponse } from "@repo/seo";
import { createFileRoute } from "@tanstack/react-router";

import { SITE } from "../lib/site";

export const Route = createFileRoute("/robots.txt")({
  server: {
    handlers: {
      GET: (): Response => textResponse(robotsTxt(SITE.url), "text/plain"),
    },
  },
});
