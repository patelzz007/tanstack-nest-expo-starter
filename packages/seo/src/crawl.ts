import { absoluteUrl, type RoutePath } from "./site.js";

/** Replaces the characters XML reserves, so that an address cannot break the document around it. */
function escapeXml(value: string): string {
  // `&` first, so that the entities written after it are left as they are.
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

/** The sitemap listing a site's public routes. */
export function sitemapXml(siteUrl: string, paths: readonly RoutePath[]): string {
  const entries = paths.map((path: RoutePath): string => `  <url><loc>${escapeXml(absoluteUrl(siteUrl, path))}</loc></url>`);

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...entries,
    "</urlset>",
    "",
  ].join("\n");
}

/** A `robots.txt` that lets crawlers in, apart from the `disallow`ed prefixes, and points at the sitemap. */
export function robotsTxt(siteUrl: string, disallow: readonly RoutePath[] = []): string {
  const rules = disallow.length === 0 ? ["Disallow:"] : disallow.map((path: RoutePath): string => `Disallow: ${path}`);

  return ["User-agent: *", ...rules, "", `Sitemap: ${absoluteUrl(siteUrl, "/sitemap.xml")}`, ""].join("\n");
}

/** A response crawlers read as `type`, such as the sitemap or `robots.txt`. */
export function textResponse(body: string, type: "application/xml" | "text/plain"): Response {
  return new Response(body, { headers: { "content-type": `${type}; charset=utf-8` } });
}
