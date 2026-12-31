import { breadcrumbJsonLd, type PageSeo, type RouteHead, type RoutePath, webSiteJsonLd } from "@repo/seo";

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

/** The account page: private, so out of search results. */
export function accountPage(): PageSeo {
  return authPage("/account", "Account");
}

/** The account's security page, out of search results too. */
export function securityPage(): PageSeo {
  return authPage("/account/security", "Security");
}

/** The sign-in page. Like every auth page, it stays out of search results. */
export function signInPage(): PageSeo {
  return {
    path: "/auth/login",
    title: `Sign in | ${SITE.name}`,
    description: `Sign in to ${SITE.name}.`,
    indexable: false,
  };
}

/** The register page, out of search results like the other auth pages. */
export function registerPage(): PageSeo {
  return {
    path: "/auth/register",
    title: `Create your account | ${SITE.name}`,
    description: `Create an account on ${SITE.name}.`,
    indexable: false,
  };
}

/** An auth page that is not one of the named ones above: out of search results, like all of them. */
export function authPage(path: RoutePath, title: string): PageSeo {
  return { path, title: `${title} | ${SITE.name}`, description: `${title} on ${SITE.name}.`, indexable: false };
}

/**
 * The head of a page an emailed link opens, whose address holds a token: it also asks the browser not to send that
 * address to any site the page links to or loads from.
 */
export function withoutReferrer(head: RouteHead): RouteHead {
  return { ...head, meta: [...head.meta, { name: "referrer", content: "no-referrer" }] };
}

/** The terms of use: a placeholder, kept out of search results until it says something. */
export function termsPage(): PageSeo {
  return {
    path: "/terms",
    title: `Terms of use | ${SITE.name}`,
    description: `The terms of use of ${SITE.name}.`,
    indexable: false,
  };
}

/** The privacy policy: a placeholder, kept out of search results until it says something. */
export function privacyPage(): PageSeo {
  return {
    path: "/privacy",
    title: `Privacy policy | ${SITE.name}`,
    description: `How ${SITE.name} handles personal data.`,
    indexable: false,
  };
}

/**
 * Every address the sitemap lists: the pages anyone may open that ask to be indexed. The todos need signing in, so a
 * crawler would only be sent to the sign-in page.
 */
export function publicPaths(): RoutePath[] {
  return ["/"];
}
