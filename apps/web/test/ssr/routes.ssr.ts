import { existsSync } from "node:fs";

import { loadServer, readPage, sitemapPaths } from "@repo/seo/testing";
import { afterAll, afterEach, describe, expect, it, vi } from "vite-plus/test";

import { hold } from "../../../../packages/query/test/fake-api";
import { todo } from "../../../../packages/query/test/fixtures";
import { StubApi } from "../../../../packages/query/test/stub-api";
import { LOCAL_EMAIL, localSessionCookie } from "../auth/local-session";

const server = await loadServer(new URL("../../dist/server/server.js", import.meta.url));
const stub = await StubApi.start([
  todo(3, { title: "Buy milk" }),
  todo(2, { title: "Buy oats", done: true }),
  todo(1, { title: "Call Ann" }),
]);
const siteUrl = process.env["VITE_SITE_URL"] ?? "http://localhost:3000";

/** Only a browser is sent a page in parts. What looks like a crawler gets it in one piece, once it is complete. */
const BROWSER = "Mozilla/5.0 (X11; Linux x86_64; rv:140.0) Gecko/20100101 Firefox/140.0";

/** The `cookie` header of a browser signed in with whatever was typed, as the local gateway keeps it. */
const SIGNED_IN = await localSessionCookie();

/** Asks the built server for a path, as a crawler does, or as a signed-in visitor when given their `cookie`. */
const request = async (path: string, cookie?: string): Promise<Response> =>
  server.fetch(
    new Request(new URL(path, "http://localhost"), {
      headers: { "user-agent": "Googlebot", ...(cookie === undefined ? {} : { cookie }) },
    }),
  );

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

describe("the todos page", () => {
  it("is served with its todos and its own head", async () => {
    const response = await request("/todos", SIGNED_IN);
    const html = await response.text();
    const page = readPage(html);

    expect(response.status).toBe(200);
    expect(page.titles).toEqual(["Todos | TanStack Nest Expo Starter"]);
    expect(page.meta.get("description")).toHaveLength(1);
    expect(page.canonicals).toEqual([new URL("/todos", siteUrl).href]);
    expect(page.jsonLdTypes).toEqual(["BreadcrumbList"]);
    expect(page.headings).toEqual(["Todos"]);
    expect(page.clientRendered).toBe(0);
    expect(page.text).toContain("Buy milk");
    expect(page.text).toContain("Buy oats");
    expect(html).not.toContain(stub.url);
  });

  it("applies the filters in the address, for which search engines are sent to the page without them", async () => {
    const page = readPage(await (await request("/todos?text=buy&done=true", SIGNED_IN)).text());

    expect(page.text).toContain("Buy oats");
    expect(page.text).not.toContain("Buy milk");
    expect(page.canonicals).toEqual([new URL("/todos", siteUrl).href]);
  });

  it("renders the page and the order in the address", async () => {
    const many = await StubApi.start(
      Array.from({ length: 12 }, (_, index) => todo(index + 1, { title: `Task ${String(index + 1).padStart(2, "0")}` })),
    );
    vi.stubEnv("API_URL", many.url);
    const { text } = readPage(await (await request("/todos?sort=title&order=asc&page=2", SIGNED_IN)).text());
    await many.stop();

    expect(text).toContain("Task 11");
    expect(text).toContain("Task 12");
    expect(text).not.toContain("Task 10");
  });

  it("sends the page before the health check is answered, and the answer after it", async () => {
    const gate = hold<undefined>();
    stub.api.healthGate = gate;
    const response = await server.fetch(
      new Request("http://localhost/todos", { headers: { "user-agent": BROWSER, cookie: SIGNED_IN } }),
    );
    let html = "";

    for await (const chunk of (response.body ?? new Blob().stream()).pipeThrough(new TextDecoderStream())) {
      html += chunk;
      if (!html.includes("API: checking…") || stub.api.healthGate === undefined) continue;
      expect(html).toContain("Buy milk");
      expect(html).not.toContain("API: ok");
      stub.api.healthGate = undefined;
      gate.resolve(undefined);
    }

    expect(stub.api.healthGate).toBeUndefined();
    expect(html).toContain("API: ok, running for 2 minutes");
  });

  it.each(["/", "/todos"])("still serves %s when the API is down, without naming its address", async (path) => {
    // Nothing listens on the discard port.
    vi.stubEnv("API_URL", "http://127.0.0.1:9");
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const response = await request(path, SIGNED_IN);
    const html = await response.text();

    expect(response.status).toBe(200);
    expect(readPage(html).headings).toHaveLength(1);
    expect(html).toMatch(/API status: (?:<!-- -->)?unreachable|The todos could not be loaded/);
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

  it("sends someone signed in on from the sign-in page, to where they were headed or home", async () => {
    expect((await request("/auth/login?returnTo=%2Ftodos", SIGNED_IN)).headers.get("location")).toBe("/todos");
    expect((await request("/auth/login", SIGNED_IN)).headers.get("location")).toBe("/");
    expect((await request("/auth/register?returnTo=%2Ftodos", SIGNED_IN)).headers.get("location")).toBe("/todos");
    expect((await request("/auth/forgot-password", SIGNED_IN)).headers.get("location")).toBe("/");
    expect((await request("/auth/2fa?challenge=abc", SIGNED_IN)).headers.get("location")).toBe("/");
  });

  it.each([
    { path: "/auth/reset-password?token=abc", title: "Choose a new password", heading: "Choose a new password" },
    { path: "/auth/reset-password", title: "Choose a new password", heading: "This link no longer works" },
    {
      path: "/auth/verify-email?token=abc",
      title: "Verify your email",
      heading: "Verifying your email",
      signedInHeading: "Open this verification link?",
    },
    { path: "/auth/verify-email?email=sam%40example.com", title: "Verify your email", heading: "Check your email" },
    {
      path: "/auth/magic-link?token=abc",
      title: "Sign in with a link",
      heading: "Signing you in",
      signedInHeading: "Sign in with this link?",
    },
  ])(
    "serves $path to anyone, signed in or not, without sending its address on",
    async ({ path, title, heading, signedInHeading = heading }) => {
      for (const [cookie, expected] of [
        [undefined, heading],
        [SIGNED_IN, signedInHeading],
      ]) {
        const response = await request(path, cookie);
        const page = readPage(await response.text());

        expect(response.status).toBe(200);
        expect(page.titles).toEqual([`${title} | TanStack Nest Expo Starter`]);
        expect(page.meta.get("robots")).toEqual(["noindex, nofollow"]);
        expect(page.meta.get("referrer")).toEqual(["no-referrer"]);
        expect(page.canonicals).toEqual([]);
        // Signed in, a link that signs in asks first, and the server renders the question.
        expect(page.headings).toEqual([expected]);
      }
    },
  );

  it("keeps the two-factor page's challenge from the sites it links to", async () => {
    const page = readPage(await (await request("/auth/2fa?challenge=abc")).text());

    expect(page.meta.get("referrer")).toEqual(["no-referrer"]);
  });

  it("keeps sending its address on from the sign-in pages, which hold no token", async () => {
    expect(readPage(await (await request("/auth/login")).text()).meta.get("referrer")).toBeUndefined();
  });

  it("drops a returnTo that leads off the site, so it leads home", async () => {
    const forged = await request("/auth/login?returnTo=%2F%2Fevil.example", SIGNED_IN);
    expect(forged.headers.get("location")).toBe("/auth/login");

    expect((await request("/auth/login", SIGNED_IN)).headers.get("location")).toBe("/");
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

  it.each([
    { path: "/account", title: "Account", sections: ["Profile", "Delete account"] },
    {
      path: "/account/security",
      title: "Security",
      sections: ["Password", "Two-factor authentication", "Passkeys", "Sign out everywhere"],
    },
  ])("serve $path to someone signed in, out of search results", async ({ path, title, sections }) => {
    const response = await request(path, SIGNED_IN);
    const html = await response.text();
    const page = readPage(html);

    expect(response.status).toBe(200);
    expect(page.titles).toEqual([`${title} | TanStack Nest Expo Starter`]);
    expect(page.meta.get("robots")).toEqual(["noindex, nofollow"]);
    expect(page.canonicals).toEqual([]);
    expect(page.headings).toEqual([title]);
    expect([...html.matchAll(/<h2[^>]*>([^<]*)<\/h2>/gu)].map((match) => match.at(1))).toEqual(sections);
    expect(page.clientRendered).toBe(0);
  });

  it("renders the profile of whoever signed in, from the address they typed", async () => {
    const html = await (await request("/account", SIGNED_IN)).text();

    expect(html).toContain(`value="${LOCAL_EMAIL}"`);
  });

  it("has the passkeys in its HTML", async () => {
    const html = await (await request("/account/security", SIGNED_IN)).text();

    expect(html).toContain("No passkeys yet.");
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
