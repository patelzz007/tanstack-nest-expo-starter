import { existsSync } from "node:fs";

import { loadServer, readPage, sitemapPaths } from "@repo/seo/testing";
import { describe, expect, it } from "vite-plus/test";

const server = await loadServer(new URL("../../dist/server/server.js", import.meta.url));
const siteUrl = process.env["VITE_SITE_URL"] ?? "http://localhost:3000";

/** Asks the built server for a path, as a crawler does. */
const request = async (path: string): Promise<Response> =>
  server.fetch(new Request(new URL(path, "http://localhost"), { headers: { "user-agent": "Googlebot" } }));

describe("web server rendering", () => {
  it("serves the home page with its content and head", async () => {
    const response = await request("/");
    const page = readPage(await response.text());

    expect(response.status).toBe(200);
    expect(page.lang).toBe("en");
    expect(page.titles).toEqual(["TanStack Nest Expo Starter"]);
    expect(page.meta.get("description")).toHaveLength(1);
    expect(page.meta.get("robots")).toBeUndefined();
    expect(page.canonicals).toEqual([new URL("/", siteUrl).href]);
    expect(page.meta.get("og:image")).toEqual([new URL("/og.png", siteUrl).href]);
    expect(page.meta.get("twitter:card")).toEqual(["summary_large_image"]);
    expect(page.jsonLdTypes).toEqual(["WebSite"]);
    expect(page.headings).toEqual(["Web"]);
    expect(page.text).toContain("API status:");
    expect(page.clientRendered).toBe(0);
  });

  it("compresses pages for a client that accepts it", async () => {
    const response = await server.fetch(new Request("http://localhost/", { headers: { "accept-encoding": "gzip" } }));

    expect(response.headers.get("content-encoding")).toBe("gzip");
  });

  it("answers an unknown address with a 404 that asks not to be indexed", async () => {
    const response = await request("/nowhere");
    const page = readPage(await response.text());

    expect(response.status).toBe(404);
    expect(page.titles).toEqual(["Page not found"]);
    expect(page.meta.get("robots")).toEqual(["noindex"]);
    expect(page.canonicals).toEqual([]);
    expect(page.headings).toEqual(["404"]);
  });

  it("lists every public page in the sitemap that robots.txt names", async () => {
    const robots = await (await request("/robots.txt")).text();
    const sitemap = await request("/sitemap.xml");

    expect(robots).toContain(`Sitemap: ${new URL("/sitemap.xml", siteUrl).href}`);
    expect(sitemap.headers.get("content-type")).toContain("application/xml");
    expect(sitemapPaths(await sitemap.text())).toEqual(["/"]);
  });

  it("ships the share image", () => {
    expect(existsSync(new URL("../../dist/client/og.png", import.meta.url))).toBe(true);
  });
});
