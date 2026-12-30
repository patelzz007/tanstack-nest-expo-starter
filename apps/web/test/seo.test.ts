import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { z } from "zod";

import { publicPaths } from "../src/lib/pages";
import { getRouter } from "../src/router";
import { Route as robots } from "../src/routes/robots[.]txt";
import { Route as sitemap } from "../src/routes/sitemap[.]xml";

/** The routes that answer crawlers with a file rather than a page. */
const CRAWLER_FILES = new Set(["/robots.txt", "/sitemap.xml"]);

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

/** Calls the `GET` handler of a server route. */
const get = async (route: typeof robots | typeof sitemap): Promise<string> => {
  const handlers = route.options.server?.handlers;
  const handler = z.object({ GET: z.custom<() => Response>() }).parse(handlers).GET;

  return handler().text();
};

describe("search engine files", () => {
  it("points robots.txt at the sitemap", async () => {
    await expect(get(robots)).resolves.toContain("Sitemap: http://localhost:3000/sitemap.xml");
  });

  it("lists the public pages in the sitemap", async () => {
    await expect(get(sitemap)).resolves.toContain("<loc>http://localhost:3000/</loc>");
  });

  it("uses the configured address", async () => {
    vi.stubEnv("VITE_SITE_URL", "https://web.example.test");
    const { SITE } = await import("../src/lib/site");

    expect(SITE.url).toBe("https://web.example.test");
  });
});

describe("routes", () => {
  const routes = Object.values(getRouter().routesById);

  it("renders every route on the server", () => {
    expect(routes.filter((route) => route.options.ssr !== undefined)).toEqual([]);
  });

  it("lists every page route in the sitemap", () => {
    const pages = routes.map((route) => route.fullPath).filter((path) => path !== "" && !CRAWLER_FILES.has(path));

    expect([...new Set(pages)]).toEqual(publicPaths());
  });
});
