import { z } from "zod";

/** A web address as deployed: scheme and host, without the path, so that route paths can be appended to it. */
const SiteUrlSchema = z.url({ protocol: /^https?$/ }).transform((value: string): string => new URL(value).origin);

/** A route path, which always starts at the root. */
export type RoutePath = `/${string}`;

/** The picture shown when a page is shared. */
export interface ShareImage {
  readonly path: RoutePath;
  readonly alt: string;
  readonly width: number;
  readonly height: number;
}

/** What every page of one application has in common. */
export interface Site {
  /** The deployed origin, from {@link siteUrlFrom}. */
  readonly url: string;
  readonly name: string;
  readonly image: ShareImage;
}

/**
 * The origin canonical links are built from: the configured address, or `fallback` while none is configured. A value
 * that is not an `http(s)` address throws, so that a mistyped setting stops the build instead of reaching crawlers.
 */
export function siteUrlFrom(configured: string | undefined, fallback: string): string {
  return SiteUrlSchema.parse(configured === undefined || configured === "" ? fallback : configured);
}

/** The full address of a route on a site. */
export function absoluteUrl(siteUrl: string, path: RoutePath): string {
  return new URL(path, siteUrl).href;
}
