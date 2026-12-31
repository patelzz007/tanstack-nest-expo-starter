import { existsSync } from "node:fs";

import { loadServer, readPage, sitemapPaths } from "@repo/seo/testing";
import { afterAll, afterEach, describe, expect, it, vi } from "vite-plus/test";

import { todo } from "../../../../packages/query/test/fixtures";
import { StubApi } from "../../../../packages/query/test/stub-api";

const server = await loadServer(new URL("../../dist/server/server.js", import.meta.url));
const stub = await StubApi.start([
  todo(3, { title: "Buy milk" }),
  todo(2, { title: "Buy oats", done: true }),
  todo(1, { title: "Call Ann" }),
]);
const siteUrl = process.env["VITE_SITE_URL"] ?? "http://localhost:3000";

/** Asks the built server for a path, as a crawler does. Nobody can sign in until #41, so nobody is signed in here. */
const request = async (path: string): Promise<Response> =>
  server.fetch(new Request(new URL(path, "http://localhost"), { headers: { "user-agent": "Googlebot" } }));

vi.stubEnv("API_URL", stub.url);

afterEach(() => {
  vi.stubEnv("API_URL", stub.url);
});

afterAll(() => stub.stop());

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
    expect(page.text).toContain("API status: ok");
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

  it.each([
    { path: "/terms", heading: "Terms of use" },
    { path: "/privacy", heading: "Privacy policy" },
  ])("serves the placeholder $path to anyone, out of search results", async ({ path, heading }) => {
    const response = await request(path);
    const page = readPage(await response.text());

    expect(response.status).toBe(200);
    expect(page.meta.get("robots")).toEqual(["noindex, nofollow"]);
    expect(page.canonicals).toEqual([]);
    expect(page.headings).toEqual([heading]);
  });

  it("ships the share image", () => {
    expect(existsSync(new URL("../../dist/client/og.png", import.meta.url))).toBe(true);
  });
});

describe("the home page", () => {
  it("is still served when the API is down, without naming its address", async () => {
    // Nothing listens on the discard port.
    vi.stubEnv("API_URL", "http://127.0.0.1:9");
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const response = await request("/");
    const html = await response.text();

    expect(response.status).toBe(200);
    expect(readPage(html).headings).toHaveLength(1);
    expect(html).toMatch(/API status: (?:<!-- -->)?unreachable/);
    expect(html).not.toContain("127.0.0.1");
  });
});

describe("signing in", () => {
  it("sends a signed-out visitor from the todos to sign in, with the address to come back to", async () => {
    const response = await request("/todos");

    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe("/auth/login?returnTo=%2Ftodos");
    expect((await request("/todos?text=buy")).headers.get("location")).toBe("/auth/login?returnTo=%2Ftodos%3Ftext%3Dbuy");
  });

  it.each([
    { path: "/auth/login?returnTo=%2Ftodos", title: "Sign in", heading: "Sign in" },
    { path: "/auth/register", title: "Create your account", heading: "Create your account" },
    { path: "/auth/forgot-password", title: "Forgot your password?", heading: "Forgot your password?" },
    { path: "/auth/2fa?challenge=abc", title: "Two-factor authentication", heading: "Two-factor authentication" },
  ])("serves $path, which stays out of search results", async ({ path, title, heading }) => {
    const response = await request(path);
    const page = readPage(await response.text());

    expect(response.status).toBe(200);
    expect(page.titles).toEqual([`${title} | TanStack Nest Expo Starter`]);
    expect(page.meta.get("robots")).toEqual(["noindex, nofollow"]);
    expect(page.canonicals).toEqual([]);
    expect(page.jsonLdTypes).toEqual([]);
    expect(page.headings).toEqual([heading]);
    expect(page.clientRendered).toBe(0);
  });

  it.each([
    { path: "/auth/reset-password?token=abc", title: "Choose a new password", heading: "Choose a new password" },
    { path: "/auth/reset-password", title: "Choose a new password", heading: "This link no longer works" },
    {
      path: "/auth/verify-email?token=abc",
      title: "Verify your email",
      heading: "Verifying your email",
    },
    { path: "/auth/verify-email?email=sam%40example.com", title: "Verify your email", heading: "Check your email" },
    {
      path: "/auth/magic-link?token=abc",
      title: "Sign in with a link",
      heading: "Signing you in",
    },
  ])("serves $path to anyone, without sending its address on", async ({ path, title, heading }) => {
    const response = await request(path);
    const page = readPage(await response.text());

    expect(response.status).toBe(200);
    expect(page.titles).toEqual([`${title} | TanStack Nest Expo Starter`]);
    expect(page.meta.get("robots")).toEqual(["noindex, nofollow"]);
    expect(page.meta.get("referrer")).toEqual(["no-referrer"]);
    expect(page.canonicals).toEqual([]);
    expect(page.headings).toEqual([heading]);
  });

  it("keeps the two-factor page's challenge from the sites it links to", async () => {
    const page = readPage(await (await request("/auth/2fa?challenge=abc")).text());

    expect(page.meta.get("referrer")).toEqual(["no-referrer"]);
  });

  it("keeps sending its address on from the sign-in pages, which hold no token", async () => {
    expect(readPage(await (await request("/auth/login")).text()).meta.get("referrer")).toBeUndefined();
  });

  it("drops a returnTo that leads off the site", async () => {
    const forged = await request("/auth/login?returnTo=%2F%2Fevil.example");

    expect(forged.status).toBe(307);
    expect(forged.headers.get("location")).toBe("/auth/login");
  });

  it.each([
    { path: "/todos/", to: "/todos" },
    { path: "/auth/login/", to: "/auth/login" },
    { path: "/auth", to: "/auth/login" },
    { path: "/auth/2fa?returnTo=%2Ftodos", to: "/auth/login?returnTo=%2Ftodos" },
  ])("leads $path to $to", async ({ path, to }) => {
    const response = await request(path);

    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe(to);
  });
});

describe("the account pages", () => {
  it.each(["/account", "/account/security"])("send a signed-out visitor from %s to sign in", async (path) => {
    const response = await request(path);

    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe(`/auth/login?returnTo=${encodeURIComponent(path)}`);
  });
});

describe("/api", () => {
  it("passes a QUERY on to the API", async () => {
    const response = await server.fetch(
      new Request("http://localhost/api/todos/search", {
        method: "QUERY",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ text: "ann" }),
      }),
    );

    expect(await response.json()).toMatchObject({ success: true, data: [{ title: "Call Ann" }] });
  });
});
