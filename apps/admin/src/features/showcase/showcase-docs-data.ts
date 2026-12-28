import { SHOWCASE_API } from "./generated/api";
import { SHOWCASE_CONTENT } from "./generated/content";
import type { ApiEntry } from "./showcase-api";
import type { ShowcaseContent } from "./showcase-content";

/** A component's written content (its overview and docs), or `null` when it has none. */
export function loadShowcaseContent(slug: string): Promise<ShowcaseContent | null> {
  return SHOWCASE_CONTENT.get(slug)?.() ?? Promise.resolve(null);
}

/** A component's generated API reference (empty when it exports nothing documentable). */
export function loadShowcaseApi(slug: string): Promise<readonly ApiEntry[]> {
  return SHOWCASE_API.get(slug)?.() ?? Promise.resolve([]);
}
