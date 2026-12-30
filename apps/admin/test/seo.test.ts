import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { z } from "zod";

import { SHOWCASE_CATALOG_ORDER } from "../src/features/showcase/showcase-catalog";
import { componentsPage, docsPage, familyPage, homePage, pagePaths, partPage, todosPage } from "../src/lib/pages";
import { getRouter } from "../src/router";
import { Route as root } from "../src/routes/__root";
import { Route as partRoute } from "../src/routes/components/$family/$part";
import { Route as docsRoute } from "../src/routes/components/$family/docs";
import { Route as familyRoute } from "../src/routes/components/$family/index";
import { Route as robots } from "../src/routes/robots[.]txt";
import { Route as sitemap } from "../src/routes/sitemap[.]xml";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

/** Calls the `GET` handler of a server route. */
const get = async (route: typeof robots | typeof sitemap): Promise<string> => {
  const handler = z.object({ GET: z.custom<() => Response>() }).parse(route.options.server?.handlers).GET;

  return handler().text();
};

describe("search engine files", () => {
  it("points robots.txt at the sitemap", async () => {
    await expect(get(robots)).resolves.toContain("Sitemap: http://localhost:3001/sitemap.xml");
  });

  it("lets crawlers fetch every page, so that they can read its noindex tag", async () => {
    const lines = (await get(robots)).split("\n");

    expect(lines).toContain("Disallow:");
    expect(lines.filter((line) => line.startsWith("Disallow: /"))).toEqual([]);
  });

  it("lists no page in the sitemap", async () => {
    const xml = await get(sitemap);

    expect(xml).toContain('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">');
    expect(xml).not.toContain("<url>");
  });

  it("uses the configured address", async () => {
    vi.stubEnv("VITE_SITE_URL", "https://admin.example.test");
    const { SITE } = await import("../src/lib/site");

    expect(SITE.url).toBe("https://admin.example.test");
  });
});

describe("page descriptions", () => {
  it.each([
    ["the home page", homePage()],
    ["the todos", todosPage()],
    ["the catalog", componentsPage()],
    ["a family", familyPage("button")],
    ["a group of examples", partPage("button", { id: "basics", label: "Basics" })],
    ["a docs page", docsPage("button")],
  ])("keeps %s out of search results", (_kind, page) => {
    expect(page.indexable).toBe(false);
    expect(page.jsonLd).toBeUndefined();
  });

  it("asks crawlers from the root not to index any page, the 404 included", () => {
    const head = z.custom<() => { meta: object[] }>().parse(root.options.head);

    expect(head().meta).toContainEqual({ name: "robots", content: "noindex, nofollow" });
  });

  it("lists every catalog component and its docs once", () => {
    const paths = pagePaths();

    expect(new Set(paths).size).toBe(paths.length);
    expect(paths).toContain("/todos");
    for (const { entry } of SHOWCASE_CATALOG_ORDER) {
      expect(paths).toContain(`/components/${entry.slug}`);
      expect(paths).toContain(`/components/${entry.slug}/docs`);
    }
  });

  it("describes a family without documentation by its examples", () => {
    expect(familyPage("no-such-family").description).toBe("0 live no-such-family examples from the component kit.");
    expect(docsPage("no-such-family").description).toBe("Documentation and API reference for no-such-family.");
  });

  it("describes a group of examples by the features in it", () => {
    expect(partPage("no-such-family", { id: "basics", label: "Basics" }).description).toBe(
      "Basics examples of no-such-family: .",
    );
  });
});

describe("routes", () => {
  it("renders every route on the server", () => {
    expect(Object.values(getRouter().routesById).filter((route) => route.options.ssr !== undefined)).toEqual([]);
  });
});

describe("the head of a missing page", () => {
  it.each([
    ["a family", familyRoute],
    ["a group of examples", partRoute],
    ["a docs page", docsRoute],
  ])("is left to the 404 page for %s", (_kind, route) => {
    const head = z.custom<(context: { params: { family: string } }) => object>().parse(route.options.head);

    expect(head({ params: { family: "nope" } })).toEqual({});
  });
});
