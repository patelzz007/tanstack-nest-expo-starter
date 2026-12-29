import { type PageSeo, type Site, siteUrlFrom, webSiteJsonLd } from "@repo/seo";
import { PROJECT_DISPLAY_NAME } from "@repo/tokens/project-identity";
import { getEnv } from "waku";

const HOME_DESCRIPTION = "Documentation for a full-stack TypeScript starter with TanStack Start, NestJS and Expo.";

/**
 * What every page of the docs shares. A function, not a constant: Waku provides the environment only once its server
 * runs, which is after modules load.
 */
export function site(): Site {
  return {
    url: siteUrlFrom(getEnv("SITE_URL"), "http://localhost:3003"),
    name: `${PROJECT_DISPLAY_NAME} docs`,
    image: { path: "/og.png", alt: `${PROJECT_DISPLAY_NAME} documentation`, width: 1200, height: 630 },
  };
}

/** The home page's title, description and structured data. */
export function homePage(current: Site): PageSeo {
  return {
    path: "/",
    title: current.name,
    description: HOME_DESCRIPTION,
    jsonLd: [webSiteJsonLd(current, HOME_DESCRIPTION)],
  };
}
