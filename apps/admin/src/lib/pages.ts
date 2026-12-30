import { breadcrumbJsonLd, type Crumb, type PageSeo, type RoutePath, webSiteJsonLd } from "@repo/seo";
import { mapValue } from "@repo/ui-kit-logic";

import { SHOWCASE_FEATURE_INDEX, SHOWCASE_FEATURE_PARTS } from "../features/showcase/generated/feature-index";
import { SHOWCASE_CATALOG_ORDER, showcaseItemBySlug, showcaseTitleOf } from "../features/showcase/showcase-catalog";
import type { ShowcaseFeatureSummary, ShowcasePart } from "../features/showcase/showcase-feature";
import { familyNames, getExamples } from "./examples";
import { SITE } from "./site";

const HOME_DESCRIPTION = "The admin app of a full-stack TypeScript starter: every component of its kit, live beside its code.";

const HOME: Crumb = { name: "Home", path: "/" };
const COMPONENTS: Crumb = { name: "Components", path: "/components" };

/** A page's title, which names the application after the page. */
const titled = (name: string): string => `${name} | ${SITE.name} admin`;

/** A page under the component catalog, with the trail that leads to it. */
function catalogPage(name: string, description: string, trail: readonly Crumb[], path: RoutePath): PageSeo {
  return {
    path,
    title: titled(name),
    description,
    jsonLd: [breadcrumbJsonLd(SITE, [HOME, COMPONENTS, ...trail])],
  };
}

/** The home page's title, description and structured data. */
export function homePage(): PageSeo {
  return {
    path: "/",
    title: `${SITE.name} admin`,
    description: HOME_DESCRIPTION,
    jsonLd: [webSiteJsonLd(SITE, HOME_DESCRIPTION)],
  };
}

/** The todos demo. Search engines see one page, whatever the filters in its address. */
export function todosPage(): PageSeo {
  return {
    path: "/todos",
    title: titled("Todos"),
    description:
      "Everything about the shared todo list: numbers, a live activity log, the trash, locks, a CSV export and a reset.",
    jsonLd: [breadcrumbJsonLd(SITE, [HOME, { name: "Todos", path: "/todos" }])],
  };
}

/** The catalog of every component. */
export function componentsPage(): PageSeo {
  return {
    path: "/components",
    title: titled("Components"),
    description: `${SHOWCASE_CATALOG_ORDER.length} documented components, each example running live beside the code that renders it.`,
    jsonLd: [breadcrumbJsonLd(SITE, [HOME, COMPONENTS])],
  };
}

/** One component, or a family of examples that has no documentation. */
export function familyPage(slug: string): PageSeo {
  const name = showcaseTitleOf(slug);
  const description =
    showcaseItemBySlug(slug)?.entry.description ?? `${getExamples(slug).length} live ${name} examples from the component kit.`;
  const path: RoutePath = `/components/${slug}`;

  return catalogPage(name, description, [{ name, path }], path);
}

/** One group of a component's examples. */
export function partPage(slug: string, part: ShowcasePart): PageSeo {
  const name = showcaseTitleOf(slug);
  const features = mapValue(SHOWCASE_FEATURE_INDEX, slug, [])
    .filter((feature: ShowcaseFeatureSummary): boolean => feature.part === part.id)
    .map((feature: ShowcaseFeatureSummary): string => feature.label);
  const path: RoutePath = `/components/${slug}/${part.id}`;

  return catalogPage(
    `${name}: ${part.label}`,
    `${part.label} examples of ${name}: ${features.join(", ")}.`,
    [
      { name, path: `/components/${slug}` },
      { name: part.label, path },
    ],
    path,
  );
}

/** One component's documentation and API reference. */
export function docsPage(slug: string): PageSeo {
  const name = showcaseTitleOf(slug);
  const path: RoutePath = `/components/${slug}/docs`;

  return catalogPage(
    `${name} docs`,
    `Documentation and API reference for ${name}. ${showcaseItemBySlug(slug)?.entry.description ?? ""}`.trim(),
    [
      { name, path: `/components/${slug}` },
      { name: "Docs", path },
    ],
    path,
  );
}

/** Every address the sitemap lists: each page the router can serve. */
export function publicPaths(): RoutePath[] {
  const documented = SHOWCASE_CATALOG_ORDER.map((item): string => item.entry.slug);
  const families = [...new Set([...documented, ...familyNames])].toSorted();

  return [
    "/",
    "/todos",
    "/components",
    ...families.map((slug: string): RoutePath => `/components/${slug}`),
    ...documented.map((slug: string): RoutePath => `/components/${slug}/docs`),
    ...documented.flatMap((slug: string): RoutePath[] =>
      mapValue(SHOWCASE_FEATURE_PARTS, slug, []).map((part: ShowcasePart): RoutePath => `/components/${slug}/${part.id}`),
    ),
  ];
}
