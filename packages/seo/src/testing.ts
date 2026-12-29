/** Reads what a crawler sees in a server response, for the server-rendering tests of each application. */
import { JSDOM } from "jsdom";
import { z } from "zod";

/** What React leaves where the server gave up on a part of the page and left it to the browser. */
const CLIENT_RENDERED_MARKER = "<!--$!-->";

/** The parts of a server-rendered document that decide how it is indexed and shared. */
export interface CrawledPage {
  readonly lang: string | null;
  readonly titles: string[];
  /** The content of every `<meta>`, by its `name` or `property`. */
  readonly meta: ReadonlyMap<string, string[]>;
  readonly canonicals: string[];
  readonly headings: string[];
  readonly jsonLdTypes: string[];
  readonly imagesWithoutAlt: number;
  /** The visible text of the body. */
  readonly text: string;
  /** How many parts of the page were not rendered on the server. */
  readonly clientRendered: number;
}

const JsonLdSchema = z.object({ "@type": z.string() });

/** Parses one server response. Scripts are not run, as for a crawler's first pass. */
export function readPage(html: string): CrawledPage {
  const { document } = new JSDOM(html).window;
  const meta = new Map<string, string[]>();

  for (const tag of document.querySelectorAll("meta[content]")) {
    const key = tag.getAttribute("name") ?? tag.getAttribute("property");
    if (key !== null) meta.set(key, [...(meta.get(key) ?? []), String(tag.getAttribute("content"))]);
  }

  const jsonLdTypes = [...document.querySelectorAll('script[type="application/ld+json"]')].map(
    (script: Element): string => JsonLdSchema.parse(JSON.parse(script.textContent))["@type"],
  );
  const body = document.createElement("div");
  body.innerHTML = document.body.innerHTML;
  for (const hidden of body.querySelectorAll("script, style, template")) hidden.remove();

  return {
    lang: document.documentElement.getAttribute("lang"),
    titles: [...document.querySelectorAll("head > title, body title")]
      .filter((title: Element): boolean => title.closest("svg") === null)
      .map((title: Element): string => title.textContent),
    meta,
    canonicals: [...document.querySelectorAll('link[rel="canonical"][href]')].map((link: Element): string =>
      String(link.getAttribute("href")),
    ),
    headings: [...document.querySelectorAll("h1")].map((heading: Element): string => heading.textContent),
    jsonLdTypes,
    imagesWithoutAlt: document.querySelectorAll("img:not([alt])").length,
    text: body.textContent,
    clientRendered: html.split(CLIENT_RENDERED_MARKER).length - 1,
  };
}

/** The request handler a built server exports. */
export interface ServerEntry {
  fetch: (request: Request) => Response | Promise<Response>;
}

const functionSchema = z.instanceof(Function);
const serverModuleSchema = z.object({
  default: z.custom<ServerEntry>((value) => z.object({ fetch: functionSchema }).safeParse(value).success),
});

/** Loads the server an application's build produced. */
export async function loadServer(entry: URL): Promise<ServerEntry> {
  return serverModuleSchema.parse(await import(entry.href)).default;
}

/** The addresses a sitemap lists, as route paths. */
export function sitemapPaths(xml: string): string[] {
  return xml
    .split("<loc>")
    .slice(1)
    .map((entry: string): string => new URL(entry.slice(0, entry.indexOf("</loc>"))).pathname);
}
