import { breadcrumbJsonLd, type PageSeo, type RoutePath, webSiteJsonLd } from "@repo/seo";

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

/** The todos demo. Search engines see one page, whatever the filters in its address. */
export function todosPage(): PageSeo {
  return {
    path: "/todos",
    title: `Todos | ${SITE.name}`,
    description: "A shared todo list with search, filters and live updates, rendered on the server and changed over REST.",
    jsonLd: [
      breadcrumbJsonLd(SITE, [
        { name: "Home", path: "/" },
        { name: "Todos", path: "/todos" },
      ]),
    ],
  };
}

/** Every address the sitemap lists. */
export function publicPaths(): RoutePath[] {
  return ["/", "/todos"];
}
