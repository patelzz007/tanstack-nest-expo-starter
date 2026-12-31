import { describe, expect, it } from "vite-plus/test";

import { loadServer, readPage, sitemapPaths } from "../testing.js";

const html = `<!doctype html><html lang="en"><head>
  <title>Guide</title>
  <meta name="description" content="How it works.">
  <meta property="og:title" content="Guide">
  <meta charset="utf-8">
  <meta itemprop="x" content="ignored">
  <link rel="canonical" href="https://example.test/guide">
  <script type="application/ld+json">{"@type":"WebSite"}</script>
</head><body>
  <h1>Guide</h1><svg><title>icon</title></svg><img src="a.png"><img src="b.png" alt="">
  <!--$!--><p>words</p><script>hidden()</script>
</body></html>`;

describe("readPage", () => {
  const page = readPage(html);

  it("reads the head", () => {
    expect(page.lang).toBe("en");
    expect(page.titles).toEqual(["Guide"]);
    expect(page.meta.get("description")).toEqual(["How it works."]);
    expect(page.meta.get("og:title")).toEqual(["Guide"]);
    expect(page.meta.size).toBe(2);
    expect(page.canonicals).toEqual(["https://example.test/guide"]);
    expect(page.jsonLdTypes).toEqual(["WebSite"]);
  });

  it("reads the body without its scripts", () => {
    expect(page.headings).toEqual(["Guide"]);
    expect(page.imagesWithoutAlt).toBe(1);
    expect(page.text).toContain("words");
    expect(page.text).not.toContain("hidden()");
    expect(page.clientRendered).toBe(1);
  });
});

describe("loadServer", () => {
  it("returns the built server's request handler", async () => {
    const server = await loadServer(new URL("../../test/server-entry.ts", import.meta.url));
    const response = await server.fetch(new Request("http://localhost/"));

    await expect(response.text()).resolves.toBe("served /");
  });

  it("refuses a module that is not a server", async () => {
    await expect(loadServer(new URL("../index.ts", import.meta.url))).rejects.toThrow();
  });
});

describe("sitemapPaths", () => {
  it("lists the paths of a sitemap", () => {
    expect(sitemapPaths("<loc>https://example.test/</loc><loc>https://example.test/a</loc>")).toEqual(["/", "/a"]);
  });
});
