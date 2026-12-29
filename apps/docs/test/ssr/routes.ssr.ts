import { type ChildProcess, spawn } from "node:child_process";
import { createServer } from "node:net";

import { readPage, sitemapPaths } from "@repo/seo/testing";
import { afterAll, beforeAll, describe, expect, it } from "vite-plus/test";
import { z } from "zod";

const siteUrl = process.env["SITE_URL"] ?? "http://localhost:3003";

/** A port nothing is listening on. */
const freePort = async (): Promise<number> =>
  new Promise((resolve, reject) => {
    const probe = createServer();
    probe.once("error", reject);
    probe.listen(0, () => {
      const { port } = z.object({ port: z.number() }).parse(probe.address());
      probe.close(() => resolve(port));
    });
  });

let server: ChildProcess;
let origin: string;

/** Waits for the server to accept requests. */
const ready = async (attempts: number): Promise<void> => {
  const answered = await fetch(origin).then(
    () => true,
    () => false,
  );
  if (answered) return;
  if (attempts === 0) throw new Error("the docs server did not start");
  await new Promise((resolve) => setTimeout(resolve, 100));
  return ready(attempts - 1);
};

beforeAll(async () => {
  const port = await freePort();
  origin = `http://127.0.0.1:${port}`;
  // The built server itself, run from the app so that it finds `dist/public`.
  server = spawn(process.execPath, ["dist/serve-node.js"], {
    cwd: new URL("../..", import.meta.url),
    env: { ...process.env, HOST: "127.0.0.1", PORT: String(port) },
    stdio: "ignore",
  });
  await ready(100);
});

afterAll(() => {
  server.kill();
});

describe("docs server rendering", () => {
  it("serves every page the sitemap lists, with its content and head", async () => {
    const paths = sitemapPaths(await (await fetch(`${origin}/sitemap.xml`)).text());

    expect(paths).toEqual(["/"]);

    const response = await fetch(`${origin}/`);
    const page = readPage(await response.text());
    const address = new URL("/", siteUrl).href;

    expect(response.status).toBe(200);
    expect(page.lang).toBe("en");
    expect(page.titles).toEqual(["TanStack Nest Expo Starter docs"]);
    expect(page.meta.get("description")).toHaveLength(1);
    expect(page.meta.get("robots")).toBeUndefined();
    expect(page.canonicals).toEqual([address]);
    expect(page.meta.get("og:image")).toEqual([new URL("/og.png", siteUrl).href]);
    expect(page.meta.get("twitter:card")).toEqual(["summary_large_image"]);
    expect(page.jsonLdTypes).toEqual(["WebSite"]);
    expect(page.headings).toEqual(["Documentation"]);
    expect(page.text).toContain("Project documentation goes here.");
    expect(page.clientRendered).toBe(0);
    expect(page.imagesWithoutAlt).toBe(0);
  });

  it("answers an unknown address with a 404 that asks not to be indexed", async () => {
    const response = await fetch(`${origin}/nowhere`);
    const page = readPage(await response.text());

    expect(response.status).toBe(404);
    expect(page.titles).toEqual(["Page not found"]);
    expect(page.meta.get("robots")).toEqual(["noindex"]);
    expect(page.canonicals).toEqual([]);
    expect(page.headings).toEqual(["404"]);
  });

  it("points crawlers at the sitemap and serves the share image", async () => {
    const robots = await (await fetch(`${origin}/robots.txt`)).text();
    const image = await fetch(`${origin}/og.png`);

    expect(robots).toContain(`Sitemap: ${new URL("/sitemap.xml", siteUrl).href}`);
    expect(image.headers.get("content-type")).toBe("image/png");
  });
});
