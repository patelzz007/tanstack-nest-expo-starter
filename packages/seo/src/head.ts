import { absoluteUrl, type RoutePath, type Site } from "./site.js";

/** A value JSON-LD can carry. */
export type JsonLdValue = string | number | boolean | JsonLdObject | JsonLdValue[];

/** One structured-data object, such as a `WebSite` or a `BreadcrumbList`. */
export interface JsonLdObject {
  [key: string]: JsonLdValue;
}

/** One `<meta>` element of a page. */
export type MetaTag = { name: string; content: string } | { property: string; content: string };

/** What one page says about itself. */
export interface PageSeo {
  readonly path: RoutePath;
  readonly title: string;
  readonly description: string;
  readonly jsonLd?: readonly JsonLdObject[];
  /**
   * `false` for a page that must stay out of search results, such as a sign-in or an admin page. It then asks crawlers
   * not to index it or follow its links, and names no canonical address and no structured data, which would contradict
   * that. Leave it out for a public page.
   */
  readonly indexable?: false;
}

/** What a page that stays out of search results tells crawlers, in a `robots` meta tag or an `X-Robots-Tag` header. */
export const NOINDEX_DIRECTIVE = "noindex, nofollow";

/**
 * The `robots` meta tag that keeps a page out of search results. Crawlers must still be allowed to fetch the page, so
 * `robots.txt` must not disallow it: a crawler that cannot read the tag can index the address from links alone.
 */
export function noindexTag(): MetaTag {
  return { name: "robots", content: NOINDEX_DIRECTIVE };
}

/** The `head` a TanStack Router route returns. */
export interface RouteHead {
  meta: ({ title: string } | MetaTag)[];
  links: { rel: string; href: string }[];
  scripts: { type: string; children: string }[];
}

/**
 * The text of a JSON-LD script element. `<` is written as an escape, so that no value can close the element early.
 */
export function jsonLdText(data: JsonLdObject): string {
  return JSON.stringify(data).replaceAll("<", "\\u003c");
}

/** The description, Open Graph and Twitter card tags of one page. */
export function metaTags(site: Site, page: PageSeo): MetaTag[] {
  const image = absoluteUrl(site.url, site.image.path);

  return [
    { name: "description", content: page.description },
    { property: "og:type", content: "website" },
    { property: "og:site_name", content: site.name },
    { property: "og:title", content: page.title },
    { property: "og:description", content: page.description },
    { property: "og:url", content: absoluteUrl(site.url, page.path) },
    { property: "og:image", content: image },
    { property: "og:image:width", content: String(site.image.width) },
    { property: "og:image:height", content: String(site.image.height) },
    { property: "og:image:alt", content: site.image.alt },
    { name: "twitter:card", content: "summary_large_image" },
    { name: "twitter:title", content: page.title },
    { name: "twitter:description", content: page.description },
    { name: "twitter:image", content: image },
    { name: "twitter:image:alt", content: site.image.alt },
  ];
}

/**
 * Everything a route puts in the document head: title, meta tags, structured data and the canonical link. A page that is
 * not `indexable` gets the `noindex` tag in place of the canonical link and the structured data.
 */
export function routeHead(site: Site, page: PageSeo): RouteHead {
  const tags = [{ title: page.title }, ...metaTags(site, page)];

  if (page.indexable === false) return { meta: [...tags, noindexTag()], links: [], scripts: [] };

  return {
    meta: tags,
    links: [{ rel: "canonical", href: absoluteUrl(site.url, page.path) }],
    scripts: (page.jsonLd ?? []).map((data: JsonLdObject): { type: string; children: string } => ({
      type: "application/ld+json",
      children: jsonLdText(data),
    })),
  };
}

/** Names the site to search engines; meant for its home page. */
export function webSiteJsonLd(site: Site, description: string): JsonLdObject {
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: site.name,
    url: absoluteUrl(site.url, "/"),
    description,
  };
}

/** One step of a page's trail from the home page. */
export interface Crumb {
  readonly name: string;
  readonly path: RoutePath;
}

/** The trail to a page, which search results can show in place of its address. */
export function breadcrumbJsonLd(site: Site, trail: readonly Crumb[]): JsonLdObject {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: trail.map((crumb: Crumb, index: number): JsonLdObject => ({
      "@type": "ListItem",
      position: index + 1,
      name: crumb.name,
      item: absoluteUrl(site.url, crumb.path),
    })),
  };
}
