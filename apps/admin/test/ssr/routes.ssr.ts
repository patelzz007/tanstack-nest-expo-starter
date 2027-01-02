import { existsSync } from "node:fs";

import type { ShowcaseDatasetMeta } from "@repo/contracts";
import { type CrawledPage, loadServer, readPage, sitemapPaths } from "@repo/seo/testing";
import { afterAll, beforeAll, describe, expect, it, vi } from "vite-plus/test";

import { todo } from "../../../../packages/query/test/fixtures";
import { StubApi } from "../../../../packages/query/test/stub-api";
import { pagePaths } from "../../src/lib/pages";
import { LOCAL_EMAILS, type LocalAccount, localSessionCookie } from "../auth/local-session";
import { storedDataset } from "../showcase/stored-showcase-data";
import { FakeAdminApi } from "../todos/fake-admin-api";

const server = await loadServer(new URL("../../dist/server/server.js", import.meta.url));
const stub = await StubApi.start([todo(2, { title: "Buy milk" }), todo(1, { title: "Call Ann" })]);
FakeAdminApi.addTo(stub.api);
// Each dataset describes itself as the API stores it (its fields, column hints and key figures); its pages hold no rows.
stub.api.showcaseMeta = (id: string): ShowcaseDatasetMeta | null => {
  try {
    return storedDataset(id).meta;
  } catch {
    return null;
  }
};
/** The one member the stub's dataset of 487 answers, as the API would send it. */
const SERVER_RENDERED_MEMBER = {
  id: "MEM-0001",
  name: "Serena Rendered",
  initials: "SR",
  email: "serena@example.com",
  company: "Orthavi Foods",
  department: "Engineering",
  team: "Platform",
  role: "Software engineer",
  country: "Malaysia",
  countryCode: "MY",
  flag: "🇲🇾",
  status: "active",
  presence: "online",
  balance: 125_000,
  transactions: 12,
  joinedAt: 1_700_000_000_000,
  lastActiveAt: 1_700_000_000_000,
  bio: "Looks after the release pipeline.",
};
const siteUrl = process.env["VITE_SITE_URL"] ?? "http://localhost:3001";

const cookies = new Map<LocalAccount, string>([
  ["admin", await localSessionCookie("admin")],
  ["user", await localSessionCookie("user")],
]);

/**
 * Asks the built server for a path, as a crawler would if it were signed in as `account`: an admin unless told
 * otherwise, since most pages need one, or nobody for `null`.
 */
const request = async (path: string, account: LocalAccount | null = "admin"): Promise<Response> => {
  const cookie = account === null ? undefined : cookies.get(account);
  const headers: Record<string, string> =
    cookie === undefined ? { "user-agent": "Googlebot" } : { "user-agent": "Googlebot", cookie };

  return server.fetch(new Request(new URL(path, "http://localhost"), { headers }));
};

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
  for (const path of pagePaths()) {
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
  it("serves every page the router can", () => {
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

  it("renders a data table's first page, as the API answered it, into the HTML", async () => {
    // Free example 34 reads /showcase-datasets/team-members-487; the server waits for its first page (#51).
    stub.api.showcasePages.set("team-members-487", { rows: [SERVER_RENDERED_MEMBER], total: 487, nextCursor: null });
    const html = await (await request("/components/data-table")).text();
    stub.api.showcasePages.clear();

    expect(readPage(html).text).toContain("Serena Rendered");
    expect(readPage(html).text).toContain("of 487");
  });

  it("includes the live previews, not only their frames", async () => {
    const button = await (await request("/components/button")).text();
    const family = await (await request("/components/sonner")).text();

    expect(button).toMatch(/data-slot="preview-snapshot">(<!--\$-->)?<[a-z]+[^>]*>/);
    expect(button).not.toContain('data-slot="feature-set-loading"');
    expect(family).toContain('data-slot="preview-snapshot"');
  });

  it.each(["/nowhere", "/components/nope", "/components/nope/docs", "/components/button/nope", "/components/sonner/docs"])(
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
    ["/todos?tab=todos", "/auth/login?returnTo=%2Ftodos%3Ftab%3Dtodos"],
    ["/account", "/auth/login?returnTo=%2Faccount"],
    ["/account/security", "/auth/login?returnTo=%2Faccount%2Fsecurity"],
  ])("sends someone signed out from %s to sign in before rendering anything", async (path, target) => {
    const response = await request(path, null);

    expect(response.status).toBe(307);
    expect(location(response)).toBe(target);
    expect(response.headers.get("x-robots-tag")).toBe("noindex, nofollow");
  });

  it("lets anyone signed out browse the components", async () => {
    const response = await request("/components/button", null);

    expect(response.status).toBe(200);
  });

  it("tells an account without the admin role that it has no access", async () => {
    const refused = await request("/todos", "user");
    expect(refused.status).toBe(307);
    expect(location(refused)).toBe("/auth/no-access?returnTo=%2Ftodos");

    const response = await request(location(refused), "user");
    const page = readPage(await response.text());

    expect(response.status).toBe(200);
    expect(page.headings).toEqual(["This account has no admin access"]);
    expect(page.text).toContain(LOCAL_EMAILS.user);
    expect([page.meta.get("robots"), page.canonicals, page.jsonLdTypes]).toEqual([["noindex, nofollow"], [], []]);
  });

  it.each([
    ["/account", "/auth/no-access?returnTo=%2Faccount"],
    ["/account/security", "/auth/no-access?returnTo=%2Faccount%2Fsecurity"],
  ])("refuses an account without the admin role %s", async (path, target) => {
    const response = await request(path, "user");

    expect(response.status).toBe(307);
    expect(location(response)).toBe(target);
  });

  it("sends an admin on from the no-access page to the page they asked for", async () => {
    const response = await request("/auth/no-access?returnTo=%2Ftodos");

    expect(response.status).toBe(307);
    expect(location(response)).toBe("/todos");
  });
});

describe("someone signed in with whatever they typed, on the server", () => {
  it("gets the account pages of that address, with its passkeys", async () => {
    const account = await (await request("/account")).text();
    const security = await (await request("/account/security")).text();

    expect(readPage(account).headings).toEqual(["Account"]);
    expect(account).toContain(`value="${LOCAL_EMAILS.admin}"`);
    expect(readPage(security).headings).toEqual(["Security"]);
    expect(security).toContain("No passkeys yet.");
  });

  it("gets an invitation for that address, which names no sender", async () => {
    const page = readPage(await (await request("/auth/accept-invite?token=x")).text());

    expect(page.headings).toEqual(["Accept your invitation"]);
    expect(page.text).toContain("You are invited to the admin app.");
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
    ["/auth/accept-invite?token=x", "This invitation has expired"],
    ["/auth/accept-invite", "This invitation has expired"],
  ])("renders %s whole, kept out of search results", async (path, heading) => {
    const response = await request(path, null);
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
      const page = readPage(await (await request(path, null)).text());

      expect(page.meta.get("referrer")).toEqual(["no-referrer"]);
    },
  );

  it.each([
    ["/auth", null, "/auth/login"],
    ["/auth/2fa", null, "/auth/login"],
    ["/auth/magic-link?returnTo=%2Ftodos", null, "/auth/login?returnTo=%2Ftodos"],
    ["/auth/login?returnTo=%2Ftodos", "admin", "/todos"],
  ] satisfies [string, LocalAccount | null, string][])("sends %s on to %s", async (path, account, target) => {
    const response = await request(path, account);

    expect(response.status).toBe(307);
    expect(location(response)).toBe(target);
  });
});
