import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { z } from "zod";

import { SHOWCASE_CATALOG_ORDER } from "../src/features/showcase/showcase-catalog";
import { docsPage, familyPage, partPage, publicPaths } from "../src/lib/pages";
import { getRouter } from "../src/router";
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

  it("lists the public pages in the sitemap", async () => {
    await expect(get(sitemap)).resolves.toContain("<loc>http://localhost:3001/components/button/docs</loc>");
  });

  it("uses the configured address", async () => {
    vi.stubEnv("VITE_SITE_URL", "https://admin.example.test");
    const { SITE } = await import("../src/lib/site");

    expect(SITE.url).toBe("https://admin.example.test");
  });
});

describe("page descriptions", () => {
  it("lists every catalog component and its docs once", () => {
    const paths = publicPaths();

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
