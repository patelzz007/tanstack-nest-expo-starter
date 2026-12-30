import { cleanup, render, screen } from "@testing-library/react";
import { Hono } from "hono";
import type { ReactElement, ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";

import { PageHead } from "../src/components/page-head";
import { site } from "../src/lib/site";
import noTrailingSlash from "../src/middleware/no-trailing-slash";
import NotFoundPage, { getConfig as notFoundConfig } from "../src/pages/404";
import { GET as robots, getConfig as robotsConfig } from "../src/pages/_api/robots.txt";
import { GET as sitemap, getConfig as sitemapConfig } from "../src/pages/_api/sitemap.xml";
import RootLayout, { getConfig as layoutConfig } from "../src/pages/_layout";
import Root, { getConfig as rootConfig } from "../src/pages/_root";
import HomePage, { getConfig as homeConfig } from "../src/pages/index";

// Waku's `Link` needs its client router, which only its own dev server or build provides.
vi.mock("waku", () => ({
  getEnv: (key: string): string | undefined => process.env[key],
  Link: ({ to, children }: { to: string; children: ReactNode }): ReactElement => <a href={to}>{children}</a>,
}));

afterEach(() => {
  cleanup();
});

describe("docs pages", () => {
  it("wraps a page in the header, which links home", async () => {
    render(await RootLayout({ children: <p>page body</p> }));

    expect(screen.getByRole("link", { name: "Docs" }).getAttribute("href")).toBe("/");
    expect(screen.getByRole("main").textContent).toBe("page body");
  });

  it("introduces the documentation on the home page", async () => {
    render(await HomePage());

    expect(screen.getByRole("heading", { name: "Documentation" })).toBeDefined();
    expect(document.title).toBe("TanStack Nest Expo Starter docs");
    expect(document.querySelector('meta[name="description"]')).not.toBeNull();
    expect(document.querySelector('link[rel="canonical"]')?.getAttribute("href")).toBe("http://localhost:3003/");
    expect(document.querySelector('script[type="application/ld+json"]')?.textContent).toContain('"WebSite"');
  });

  it("builds addresses from the configured site URL", () => {
    vi.stubEnv("SITE_URL", "https://docs.example.test");

    expect(site().url).toBe("https://docs.example.test");
    vi.unstubAllEnvs();
  });

  it("renders a page without structured data", () => {
    render(<PageHead site={site()} page={{ path: "/guide", title: "Guide", description: "How." }} />);

    expect(document.title).toBe("Guide");
    expect(document.querySelector("script")).toBeNull();
  });

  it("asks search engines to leave the 404 page out", async () => {
    render(await NotFoundPage());

    expect(screen.getByRole("heading", { name: "404" })).toBeDefined();
    expect(document.querySelector('meta[name="robots"]')?.getAttribute("content")).toBe("noindex");
  });

  it("states the language of every document", async () => {
    const element = await Root({ children: <p>page</p> });

    expect(element.props).toMatchObject({ lang: "en" });
  });

  it("lists its pages in the sitemap that robots.txt names", async () => {
    await expect((await sitemap()).text()).resolves.toContain("<loc>http://localhost:3003/</loc>");
    await expect((await robots()).text()).resolves.toContain("Sitemap: http://localhost:3003/sitemap.xml");
  });

  it("prerenders every page and file at build time", async () => {
    await expect(layoutConfig()).resolves.toEqual({ render: "static" });
    await expect(homeConfig()).resolves.toEqual({ render: "static" });
    for (const config of [notFoundConfig, rootConfig, sitemapConfig, robotsConfig]) {
      await expect(config()).resolves.toEqual({ render: "static" });
    }
  });
});

describe("trailing slash middleware", () => {
  const app = new Hono().use(noTrailingSlash()).get("/guide", (context) => context.text("guide"));

  it("redirects a trailing slash away", async () => {
    const response = await app.request("/guide/");

    expect(response.status).toBe(301);
    expect(response.headers.get("location")).toBe("http://localhost/guide");
  });

  it("leaves a clean address alone", async () => {
    const response = await app.request("/guide");

    await expect(response.text()).resolves.toBe("guide");
  });
});
