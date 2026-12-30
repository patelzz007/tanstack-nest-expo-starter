import { existsSync } from "node:fs";

import { type CrawledPage, loadServer, readPage, sitemapPaths } from "@repo/seo/testing";
import { afterAll, beforeAll, describe, expect, it, vi } from "vite-plus/test";

import { todo } from "../../../../packages/query/test/fixtures";
import { StubApi } from "../../../../packages/query/test/stub-api";
import { FakeAdminApi } from "../todos/fake-admin-api";

const server = await loadServer(new URL("../../dist/server/server.js", import.meta.url));
const stub = await StubApi.start([todo(2, { title: "Buy milk" }), todo(1, { title: "Call Ann" })]);
FakeAdminApi.addTo(stub.api);
const siteUrl = process.env["VITE_SITE_URL"] ?? "http://localhost:3001";

/** Asks the built server for a path, as a crawler does. */
const request = async (path: string): Promise<Response> =>
  server.fetch(new Request(new URL(path, "http://localhost"), { headers: { "user-agent": "Googlebot" } }));

interface Served {
  readonly path: string;
  readonly status: number;
  readonly page: CrawledPage;
}

const served: Served[] = [];

/** The pages for which `value` is not what `expected` returns, named so that a failure says which. */
const failing = <T>(value: (entry: Served) => T, expected: (entry: Served) => T): string[] =>
  served.filter((entry) => JSON.stringify(value(entry)) !== JSON.stringify(expected(entry))).map((entry) => entry.path);

vi.stubEnv("API_URL", stub.url);

afterAll(async () => {
  vi.unstubAllEnvs();
  await stub.stop();
});

beforeAll(async () => {
  const paths = sitemapPaths(await (await request("/sitemap.xml")).text());

  for (const path of paths) {
    const response = await request(path);
    served.push({ path, status: response.status, page: readPage(await response.text()) });
  }
}, 600_000);

describe("admin server rendering", () => {
  it("serves every page the sitemap lists", () => {
    expect(served.length).toBeGreaterThan(100);
    expect(
      failing(
        (entry) => entry.status,
        () => 200,
      ),
    ).toEqual([]);
  });

  it("gives every page its own title and description", () => {
    const titles = served.map(({ page }) => page.titles.join("|"));
    const descriptions = served.map(({ page }) => page.meta.get("description")?.join("|") ?? "");

    expect(
      failing(
        ({ page }) => [page.titles.length, page.meta.get("description")?.length],
        () => [1, 1],
      ),
    ).toEqual([]);
    expect(titles.filter((title, index) => titles.indexOf(title) !== index)).toEqual([]);
    expect(descriptions.filter((description, index) => descriptions.indexOf(description) !== index)).toEqual([]);
  });

  it("names each page's canonical address and share image, and lets it be indexed", () => {
    expect(
      failing(
        ({ page }) => [page.canonicals, page.meta.get("og:url"), page.meta.get("og:image"), page.meta.get("twitter:card")],
        ({ path }) => {
          const address = new URL(path, siteUrl).href;
          return [[address], [address], [new URL("/og.png", siteUrl).href], ["summary_large_image"]];
        },
      ),
    ).toEqual([]);
    expect(served.filter(({ page }) => page.meta.has("robots"))).toEqual([]);
    expect(served.filter(({ page }) => page.jsonLdTypes.length !== 1)).toEqual([]);
  });

  it("sends each page's whole content, with one main heading and no image lacking alt text", () => {
    expect(
      failing(
        ({ page }) => [page.lang, page.headings.length, page.clientRendered, page.imagesWithoutAlt],
        () => ["en", 1, 0, 0],
      ),
    ).toEqual([]);
  });

  it("puts what the API answered into the HTML, but not where the API is", async () => {
    const home = await (await request("/")).text();
    const todos = await (await request("/todos?tab=todos")).text();
    const overview = await (await request("/todos")).text();

    expect(readPage(home).text).toContain("API status: ok");
    expect(readPage(todos).text).toContain("Buy milk");
    expect(readPage(overview).text).toContain("In the trash");
    expect(home + todos + overview).not.toContain(stub.url);
  });

  it.each(["/", "/todos"])("still serves %s when the API is down", async (path) => {
    // Nothing listens on the discard port.
    vi.stubEnv("API_URL", "http://127.0.0.1:9");
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const response = await request(path);
    vi.stubEnv("API_URL", stub.url);

    expect(response.status).toBe(200);
    expect(readPage(await response.text()).headings).toHaveLength(1);
  });

  it("includes the live previews, not only their frames", async () => {
    const button = await (await request("/components/button")).text();
    const family = await (await request("/components/data-grid")).text();

    expect(button).toMatch(/data-slot="preview-snapshot">(<!--\$-->)?<[a-z]+[^>]*>/);
    expect(button).not.toContain('data-slot="feature-set-loading"');
    expect(family).toContain('data-slot="preview-snapshot"');
  });

  it.each(["/nowhere", "/components/nope", "/components/nope/docs", "/components/button/nope", "/components/data-grid/docs"])(
    "answers %s with a 404 that asks not to be indexed",
    async (path) => {
      const response = await request(path);
      const page = readPage(await response.text());

      expect(response.status).toBe(404);
      expect(page.titles).toEqual(["Page not found"]);
      expect(page.meta.get("robots")).toEqual(["noindex"]);
      expect(page.canonicals).toEqual([]);
    },
  );

  it("compresses pages for a client that accepts it", async () => {
    const response = await server.fetch(new Request("http://localhost/", { headers: { "accept-encoding": "gzip" } }));

    expect(response.headers.get("content-encoding")).toBe("gzip");
  });

  it("points crawlers at the sitemap from robots.txt and ships the share image", async () => {
    const robots = await (await request("/robots.txt")).text();

    expect(robots).toContain(`Sitemap: ${new URL("/sitemap.xml", siteUrl).href}`);
    expect(existsSync(new URL("../../dist/client/og.png", import.meta.url))).toBe(true);
  });
});
