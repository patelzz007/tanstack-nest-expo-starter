import { type PageSeo, type RoutePath, webSiteJsonLd } from "@repo/seo";

import { SITE } from "./site";

const HOME_DESCRIPTION =
  "The web app of a full-stack TypeScript starter: TanStack Start, rendered on the server, with a NestJS API.";

/** The home page's title, description and structured data. */
export function homePage(): PageSeo {
  return {
    path: "/",
    title: SITE.name,
    description: HOME_DESCRIPTION,
    jsonLd: [webSiteJsonLd(SITE, HOME_DESCRIPTION)],
  };
}

/** Every address the sitemap lists. */
export function publicPaths(): RoutePath[] {
  return ["/"];
}
