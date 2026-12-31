/**
 * Which zone a grid writes instants in (Phase 0 answer 2: each viewer sees their own). The domain never reads the
 * runtime: it asks a {@link TimeZonePort}, which an adapter fills. The rule, in order:
 *
 * 1. a zone the consumer names (a user's profile setting, or a cookie the app wrote), when it is a known zone;
 * 2. otherwise the viewer's zone, from the port, once the runtime can know it (a browser after hydration, a phone);
 * 3. otherwise the platform's zone, `PLATFORM_DISPLAY_REGION.timeZone`, which is also what a server render and the
 *    hydrating client both use, so their text is identical and React reports no mismatch.
 *
 * The locale always comes from the consumer (answer 27).
 */
import { PLATFORM_DISPLAY_REGION, type DisplayRegion } from "../../time/display-region";
import { isKnownTimeZone } from "./date-format";

/** Where a viewer's time zone comes from. An adapter implements it at the edge of each runtime. */
export interface TimeZonePort {
  /** The viewer's IANA zone, or `null` where this runtime cannot know it (a server render, a hydrating client). */
  readonly viewerTimeZone: () => string | null;
}

/** Where the zone a grid uses came from: the consumer, the viewer's runtime, or the platform fallback. */
export type TimeZoneSource = "consumer" | "viewer" | "platform";

/** The region a grid writes instants in, and where its zone came from (a renderer can mark a provisional zone). */
export interface ResolvedDisplayRegion extends DisplayRegion {
  readonly source: TimeZoneSource;
}

/** What {@link resolveDisplayRegion} needs. */
export interface DisplayRegionRequest {
  /** BCP 47 locale from the consumer, for example `en-MY`. */
  readonly locale: string;
  /** A zone the consumer names, or `undefined` to use the viewer's. */
  readonly timeZone?: string | undefined;
  /** The viewer's zone. */
  readonly port: TimeZonePort;
  /** The zone used where neither is known. Default: `PLATFORM_DISPLAY_REGION.timeZone` (`Asia/Kuala_Lumpur`). */
  readonly fallbackTimeZone?: string | undefined;
}

/** The region instants are written in, by the rule in this module's comment. An unknown zone is skipped, never used. */
export function resolveDisplayRegion(request: DisplayRegionRequest): ResolvedDisplayRegion {
  const { locale, timeZone, port } = request;
  if (timeZone !== undefined && isKnownTimeZone(timeZone)) {
    return { locale, timeZone, source: "consumer" };
  }
  const viewer = port.viewerTimeZone();
  if (viewer !== null && isKnownTimeZone(viewer)) {
    return { locale, timeZone: viewer, source: "viewer" };
  }
  return { locale, timeZone: request.fallbackTimeZone ?? PLATFORM_DISPLAY_REGION.timeZone, source: "platform" };
}

/** A port that never knows the viewer: a server render, and a test that pins the fallback. */
export const UNKNOWN_VIEWER_TIME_ZONE: TimeZonePort = { viewerTimeZone: (): null => null };

/** A port that always answers `timeZone`: tests, and a native app that pins one zone. */
export function fixedTimeZonePort(timeZone: string): TimeZonePort {
  return { viewerTimeZone: (): string => timeZone };
}

/**
 * The runtime's own zone, from `Intl` (a browser, Hermes, Node). Only call it where the runtime IS the viewer: on a
 * phone, or in a browser after hydration. On a server it would report the server's zone.
 */
export const RUNTIME_TIME_ZONE: TimeZonePort = {
  viewerTimeZone: (): string | null => {
    const zone = new Intl.DateTimeFormat().resolvedOptions().timeZone;
    return zone === "" ? null : zone;
  },
};
