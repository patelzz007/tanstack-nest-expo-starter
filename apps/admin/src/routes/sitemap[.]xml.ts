import { sitemapXml, textResponse } from "@repo/seo";
import { createFileRoute } from "@tanstack/react-router";

import { SITE } from "../lib/site";

// Empty, because no admin page belongs in search results. It is still served, so that the address `robots.txt` names
// answers with a valid sitemap rather than a 404.
export const Route = createFileRoute("/sitemap.xml")({
  server: {
    handlers: {
      GET: (): Response => textResponse(sitemapXml(SITE.url, []), "application/xml"),
    },
  },
});
