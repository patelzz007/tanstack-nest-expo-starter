import { existsSync } from "node:fs";

import { type CrawledPage, loadServer, readPage, sitemapPaths } from "@repo/seo/testing";
import { afterAll, beforeAll, describe, expect, it, vi } from "vite-plus/test";

import { todo } from "../../../../packages/query/test/fixtures";
import { StubApi } from "../../../../packages/query/test/stub-api";
import { pagePaths } from "../../src/lib/pages";
import { FakeAdminApi } from "../todos/fake-admin-api";

const server = await loadServer(new URL("../../dist/server/server.js", import.meta.url));
const stub = await StubApi.start([todo(2, { title: "Buy milk" }), todo(1, { title: "Call Ann" })]);
FakeAdminApi.addTo(stub.api);
const siteUrl = process.env["VITE_SITE_URL"] ?? "http://localhost:3001";

/**
 * The pages only an admin may open. Nobody can sign in until #41, so the built server sends each to sign in; what they
 * render is checked in jsdom, signed in through the tests' fake.
 */
const ADMIN_ONLY = new Set(["/", "/todos", "/account", "/account/security"]);

/** Asks the built server for a path, as a crawler does. Nobody can sign in until #41, so nobody is signed in here. */
const request = async (path: string): Promise<Response> =>
  server.fetch(new Request(new URL(path, "http://localhost"), { headers: { "user-agent": "Googlebot" } }));

/** Where a redirect leads, as a path on this site. */
const location = (response: Response): string => {
  const target = new URL(response.headers.get("location") ?? "", "http://localhost");
  return `${target.pathname}${target.search}`;
};

interface Served {
  readonly path: string;
  readonly status: number;
  readonly robotsHeader: string | null;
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
  for (const path of pagePaths().filter((page): boolean => !ADMIN_ONLY.has(page))) {
    const response = await request(path);
    served.push({
      path,
      status: response.status,
      robotsHeader: response.headers.get("x-robots-tag"),
      page: readPage(await response.text()),
    });
  }
}, 600_000);

describe("admin server rendering", () => {
  it("serves every page the router can that anyone may open", () => {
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

  it("keeps every page out of search results, with one robots tag, the header, no canonical and no structured data", () => {
    expect(
      failing(
        ({ page, robotsHeader }) => [page.meta.get("robots"), robotsHeader, page.canonicals, page.jsonLdTypes],
        () => [["noindex, nofollow"], "noindex, nofollow", [], []],
      ),
    ).toEqual([]);
  });

  it("still names each page's address and share image for a link shared by hand", () => {
    expect(
      failing(
        ({ page }) => [page.meta.get("og:url"), page.meta.get("og:image"), page.meta.get("twitter:card")],
        ({ path }) => [[new URL(path, siteUrl).href], [new URL("/og.png", siteUrl).href], ["summary_large_image"]],
      ),
    ).toEqual([]);
  });

  it("sends each page's whole content, with one main heading and no image lacking alt text", () => {
    expect(
      failing(
        ({ page }) => [page.lang, page.headings.length, page.clientRendered, page.imagesWithoutAlt],
        () => ["en", 1, 0, 0],
      ),
    ).toEqual([]);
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
      expect(page.meta.get("robots")).toEqual(["noindex, nofollow"]);
      expect(response.headers.get("x-robots-tag")).toBe("noindex, nofollow");
      expect(page.canonicals).toEqual([]);
    },
  );

  it("compresses pages for a client that accepts it", async () => {
    const response = await server.fetch(new Request("http://localhost/components", { headers: { "accept-encoding": "gzip" } }));

    expect(response.headers.get("content-encoding")).toBe("gzip");
  });

  it("lets crawlers fetch every page from robots.txt, so that they see its noindex, and ships the share image", async () => {
    const robots = await (await request("/robots.txt")).text();

    expect(robots).toContain(`Sitemap: ${new URL("/sitemap.xml", siteUrl).href}`);
    expect(robots.split("\n").filter((line) => line.startsWith("Disallow: /"))).toEqual([]);
    expect(existsSync(new URL("../../dist/client/og.png", import.meta.url))).toBe(true);
  });

  it("lists no page in the sitemap", async () => {
    const response = await request("/sitemap.xml");

    expect(response.status).toBe(200);
    expect(response.headers.get("x-robots-tag")).toBe("noindex, nofollow");
    expect(sitemapPaths(await response.text())).toEqual([]);
  });
});

describe("who may open which admin page, on the server", () => {
  it.each([
    ["/", "/auth/login"],
    ["/todos", "/auth/login?returnTo=%2Ftodos"],
    ["/todos?tab=todos", "/auth/login?returnTo=%2Ftodos%3Ftab%3Dtodos"],
    ["/account", "/auth/login?returnTo=%2Faccount"],
    ["/account/security", "/auth/login?returnTo=%2Faccount%2Fsecurity"],
  ])("sends someone signed out from %s to sign in before rendering anything", async (path, target) => {
    const response = await request(path);

    expect(response.status).toBe(307);
    expect(location(response)).toBe(target);
    expect(response.headers.get("x-robots-tag")).toBe("noindex, nofollow");
  });

  it("lets anyone signed out browse the components", async () => {
    const response = await request("/components/button");

    expect(response.status).toBe(200);
  });
});

describe("the sign-in pages, on the server", () => {
  it.each([
    ["/auth/login", "Sign in to admin"],
    ["/auth/forgot-password", "Forgot your password?"],
    ["/auth/forgot-password?email=admin%40example.com", "Check your email"],
    ["/auth/2fa?challenge=x", "Two-factor authentication"],
    ["/auth/reset-password?token=x", "Choose a new password"],
    ["/auth/magic-link?email=admin%40example.com", "Check your email"],
    ["/auth/accept-invite?token=x", "This invitation could not be opened"],
    ["/auth/accept-invite", "This invitation has expired"],
  ])("renders %s whole, kept out of search results", async (path, heading) => {
    const response = await request(path);
    const page = readPage(await response.text());

    expect(response.status).toBe(200);
    expect(page.headings).toEqual([heading]);
    expect([page.meta.get("robots"), page.canonicals, page.jsonLdTypes, page.clientRendered]).toEqual([
      ["noindex, nofollow"],
      [],
      [],
      0,
    ]);
    expect(response.headers.get("x-robots-tag")).toBe("noindex, nofollow");
  });

  it.each(["/auth/2fa?challenge=x", "/auth/reset-password?token=x", "/auth/magic-link?token=x", "/auth/accept-invite?token=x"])(
    "keeps the token in the address of %s from other sites",
    async (path) => {
      const page = readPage(await (await request(path)).text());

      expect(page.meta.get("referrer")).toEqual(["no-referrer"]);
    },
  );

  it.each([
    ["/auth", "/auth/login"],
    ["/auth/2fa", "/auth/login"],
    ["/auth/magic-link?returnTo=%2Ftodos", "/auth/login?returnTo=%2Ftodos"],
  ] satisfies [string, string][])("sends %s on to %s", async (path, target) => {
    const response = await request(path);

    expect(response.status).toBe(307);
    expect(location(response)).toBe(target);
  });
});
