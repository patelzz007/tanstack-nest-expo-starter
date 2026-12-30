import { describe, expect, it } from "vite-plus/test";

import {
  absoluteUrl,
  breadcrumbJsonLd,
  jsonLdText,
  NOINDEX_DIRECTIVE,
  noindexTag,
  robotsTxt,
  routeHead,
  type Site,
  sitemapXml,
  siteUrlFrom,
  textResponse,
  webSiteJsonLd,
} from "../src/index.js";

const site: Site = {
  url: "https://example.test",
  name: "Example",
  image: { path: "/og.png", alt: "Example card", width: 1200, height: 630 },
};

describe("siteUrlFrom", () => {
  it("keeps the origin of the configured address", () => {
    expect(siteUrlFrom("https://example.test/some/path/", "http://localhost:3000")).toBe("https://example.test");
  });

  it.each([undefined, ""])("falls back while the setting is %j", (configured) => {
    expect(siteUrlFrom(configured, "http://localhost:3000")).toBe("http://localhost:3000");
  });

  it.each(["example.test", "ftp://example.test"])("refuses %s", (configured) => {
    expect(() => siteUrlFrom(configured, "http://localhost:3000")).toThrow();
  });
});

describe("routeHead", () => {
  const head = routeHead(site, { path: "/guide", title: "Guide", description: "How it works." });

  it("titles and describes the page", () => {
    expect(head.meta).toContainEqual({ title: "Guide" });
    expect(head.meta).toContainEqual({ name: "description", content: "How it works." });
  });

  it("names one canonical address, also for sharing", () => {
    expect(head.links).toEqual([{ rel: "canonical", href: "https://example.test/guide" }]);
    expect(head.meta).toContainEqual({ property: "og:url", content: "https://example.test/guide" });
  });

  it("shares with a full image address", () => {
    expect(head.meta).toContainEqual({ property: "og:image", content: "https://example.test/og.png" });
    expect(head.meta).toContainEqual({ name: "twitter:card", content: "summary_large_image" });
  });

  it("carries structured data only when the page has some", () => {
    const data = webSiteJsonLd(site, "An example.");
    const withData = routeHead(site, { path: "/", title: "Home", description: "Home.", jsonLd: [data] });

    expect(withData.scripts).toEqual([{ type: "application/ld+json", children: JSON.stringify(data) }]);
    expect(head.scripts).toEqual([]);
  });

  it("asks crawlers to index and follow a page unless it says otherwise", () => {
    expect(head.meta).not.toContainEqual(expect.objectContaining({ name: "robots" }));
  });

  it("keeps a page out of search results when it is not indexable, without a canonical or structured data", () => {
    const data = webSiteJsonLd(site, "An example.");
    const hidden = routeHead(site, {
      path: "/auth/login",
      title: "Sign in",
      description: "Sign in.",
      jsonLd: [data],
      indexable: false,
    });

    expect(hidden.meta.at(-1)).toEqual({ name: "robots", content: "noindex, nofollow" });
    expect(hidden.meta.slice(0, -1)).not.toContainEqual(expect.objectContaining({ name: "robots" }));
    expect(hidden.meta).toContainEqual({ title: "Sign in" });
    expect(hidden.links).toEqual([]);
    expect(hidden.scripts).toEqual([]);
  });

  it("gives the same directive for a meta tag and for a header", () => {
    expect(noindexTag()).toEqual({ name: "robots", content: NOINDEX_DIRECTIVE });
    expect(NOINDEX_DIRECTIVE).toBe("noindex, nofollow");
  });

  it("keeps a value from closing its script element", () => {
    const text = jsonLdText({ name: "</script><p>" });

    expect(text).not.toContain("<");
    expect(JSON.parse(text)).toEqual({ name: "</script><p>" });
  });
});

describe("structured data", () => {
  it("describes the site", () => {
    expect(webSiteJsonLd(site, "An example.")).toMatchObject({ "@type": "WebSite", url: "https://example.test/" });
  });

  it("numbers the steps of a trail from one", () => {
    const trail = breadcrumbJsonLd(site, [
      { name: "Home", path: "/" },
      { name: "Guide", path: "/guide" },
    ]);

    expect(trail["itemListElement"]).toEqual([
      { "@type": "ListItem", position: 1, name: "Home", item: "https://example.test/" },
      { "@type": "ListItem", position: 2, name: "Guide", item: "https://example.test/guide" },
    ]);
  });
});

describe("crawler files", () => {
  it("lists full, escaped addresses in the sitemap", () => {
    const xml = sitemapXml(site.url, ["/", "/it's"]);

    expect(xml).toContain("<loc>https://example.test/</loc>");
    expect(xml).toContain("<loc>https://example.test/it&apos;s</loc>");
  });

  it("escapes every reserved character of an origin", () => {
    expect(sitemapXml("https://example.test", ["/a?x=1&y=2"])).toContain("x=1&amp;y=2");
    expect(absoluteUrl(site.url, '/<>"')).toBe("https://example.test/%3C%3E%22");
  });

  it("allows everything by default and names the sitemap", () => {
    expect(robotsTxt(site.url)).toBe("User-agent: *\nDisallow:\n\nSitemap: https://example.test/sitemap.xml\n");
  });

  it("keeps crawlers out of the given prefixes", () => {
    expect(robotsTxt(site.url, ["/RSC/"])).toContain("Disallow: /RSC/\n");
  });

  it("labels the response", async () => {
    const response = textResponse("body", "text/plain");

    expect(response.headers.get("content-type")).toBe("text/plain; charset=utf-8");
    await expect(response.text()).resolves.toBe("body");
  });
});
