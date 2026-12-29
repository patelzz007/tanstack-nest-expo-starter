import { sitemapXml, textResponse } from "@repo/seo";
import { createFileRoute } from "@tanstack/react-router";

import { publicPaths } from "../lib/pages";
import { SITE } from "../lib/site";

export const Route = createFileRoute("/sitemap.xml")({
  server: {
    handlers: {
      GET: (): Response => textResponse(sitemapXml(SITE.url, publicPaths()), "application/xml"),
    },
  },
});
