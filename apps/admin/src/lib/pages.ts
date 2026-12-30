import type { PageSeo, RouteHead, RoutePath } from "@repo/seo";
import { mapValue } from "@repo/ui-kit-logic";

import { SHOWCASE_FEATURE_INDEX, SHOWCASE_FEATURE_PARTS } from "../features/showcase/generated/feature-index";
import { SHOWCASE_CATALOG_ORDER, showcaseItemBySlug, showcaseTitleOf } from "../features/showcase/showcase-catalog";
import type { ShowcaseFeatureSummary, ShowcasePart } from "../features/showcase/showcase-feature";
import { familyNames, getExamples } from "./examples";
import { SITE } from "./site";

/** A page's title, which names the application after the page. */
const titled = (name: string): string => `${name} | ${SITE.name} admin`;

/**
 * One admin page. None is `indexable`: the admin app is for the people who run the site, so no page of it belongs in
 * search results, and none names a canonical address or structured data.
 */
function adminPage(path: RoutePath, title: string, description: string): PageSeo {
  return { path, title, description, indexable: false };
}

/** The home page's title and description. */
export function homePage(): PageSeo {
  return adminPage(
    "/",
    `${SITE.name} admin`,
    "The admin app of a full-stack TypeScript starter: every component of its kit, live beside its code.",
  );
}

/** The todos demo. */
export function todosPage(): PageSeo {
  return adminPage(
    "/todos",
    titled("Todos"),
    "Everything about the shared todo list: numbers, a live activity log, the trash, locks, a CSV export and a reset.",
  );
}

/** The sign-in page. */
export function signInPage(): PageSeo {
  return adminPage("/auth/login", titled("Sign in"), "Sign in to the admin app with the account you were invited with.");
}

/** The second step of signing in. */
export function twoFactorPage(): PageSeo {
  return adminPage("/auth/2fa", titled("Two-factor authentication"), "Enter the code from your authenticator app to sign in.");
}

/** Asking for a link to reset a forgotten password. */
export function forgotPasswordPage(): PageSeo {
  return adminPage("/auth/forgot-password", titled("Forgot password"), "Get a link to reset the password of your admin account.");
}

/** Choosing a new password from a reset link. */
export function resetPasswordPage(): PageSeo {
  return adminPage("/auth/reset-password", titled("Choose a new password"), "Choose a new password for your admin account.");
}

/** Signing in with an emailed link. */
export function magicLinkPage(): PageSeo {
  return adminPage("/auth/magic-link", titled("Sign in with a link"), "Sign in to the admin app with a link sent to your email.");
}

/** Accepting an invitation to the admin app. */
export function acceptInvitePage(): PageSeo {
  return adminPage(
    "/auth/accept-invite",
    titled("Accept your invitation"),
    "Join the admin app with the invitation you were sent.",
  );
}

/**
 * The head of a page whose address carries a token or a challenge: it asks the browser not to send that address to
 * another site as the referrer, when a link on the page is followed.
 */
export function withoutReferrer(head: RouteHead): RouteHead {
  return { ...head, meta: [...head.meta, { name: "referrer", content: "no-referrer" }] };
}

/** The admin's own profile. */
export function accountPage(): PageSeo {
  return adminPage("/account", titled("Account"), "Your name and the email address you sign in to admin with.");
}

/** How the admin signs in, and where. */
export function securityPage(): PageSeo {
  return adminPage("/account/security", titled("Security"), "Your password, two-factor authentication, passkeys and sessions.");
}

/** Where an account without the admin role is told so. */
export function noAccessPage(): PageSeo {
  return adminPage(
    "/auth/no-access",
    titled("No admin access"),
    "This account cannot open the admin app. Sign out to use an admin account.",
  );
}

/** The catalog of every component. */
export function componentsPage(): PageSeo {
  return adminPage(
    "/components",
    titled("Components"),
    `${SHOWCASE_CATALOG_ORDER.length} documented components, each example running live beside the code that renders it.`,
  );
}

/** One component, or a family of examples that has no documentation. */
export function familyPage(slug: string): PageSeo {
  const name = showcaseTitleOf(slug);
  const description =
    showcaseItemBySlug(slug)?.entry.description ?? `${getExamples(slug).length} live ${name} examples from the component kit.`;

  return adminPage(`/components/${slug}`, titled(name), description);
}

/** One group of a component's examples. */
export function partPage(slug: string, part: ShowcasePart): PageSeo {
  const name = showcaseTitleOf(slug);
  const features = mapValue(SHOWCASE_FEATURE_INDEX, slug, [])
    .filter((feature: ShowcaseFeatureSummary): boolean => feature.part === part.id)
    .map((feature: ShowcaseFeatureSummary): string => feature.label);

  return adminPage(
    `/components/${slug}/${part.id}`,
    titled(`${name}: ${part.label}`),
    `${part.label} examples of ${name}: ${features.join(", ")}.`,
  );
}

/** One component's documentation and API reference. */
export function docsPage(slug: string): PageSeo {
  const name = showcaseTitleOf(slug);

  return adminPage(
    `/components/${slug}/docs`,
    titled(`${name} docs`),
    `Documentation and API reference for ${name}. ${showcaseItemBySlug(slug)?.entry.description ?? ""}`.trim(),
  );
}

/**
 * Every address of a page the router can serve. The sitemap lists none of them, since no admin page is indexed; the
 * server-rendering tests walk this list to check each page instead.
 */
export function pagePaths(): RoutePath[] {
  const documented = SHOWCASE_CATALOG_ORDER.map((item): string => item.entry.slug);
  const families = [...new Set([...documented, ...familyNames])].toSorted();

  return [
    "/",
    "/todos",
    "/account",
    "/account/security",
    "/components",
    ...families.map((slug: string): RoutePath => `/components/${slug}`),
    ...documented.map((slug: string): RoutePath => `/components/${slug}/docs`),
    ...documented.flatMap((slug: string): RoutePath[] =>
      mapValue(SHOWCASE_FEATURE_PARTS, slug, []).map((part: ShowcasePart): RoutePath => `/components/${slug}/${part.id}`),
    ),
  ];
}

/** The title of the page shown when a page cannot be loaded. */
export function errorPageTitle(): string {
  return titled("Something went wrong");
}
