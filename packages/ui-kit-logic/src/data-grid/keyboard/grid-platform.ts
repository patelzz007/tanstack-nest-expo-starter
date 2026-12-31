// Which modifier is the shortcut key (owner answer 51): Cmd on macOS (and on an iPad or iPhone with a keyboard), Ctrl
// everywhere else. The domain never reads `navigator`; a platform port tells it, and the web adapter in `packages/ui`
// fills the port from the browser.

/** The two keyboard conventions the grid knows. */
export type GridPlatform = "mac" | "other";

/** The port the grid asks for its platform. */
export interface GridPlatformPort {
  readonly platform: () => GridPlatform;
}

const APPLE_PLATFORM = /mac|iphone|ipad|ipod/i;

/**
 * The convention of a platform name, as `navigator.userAgentData.platform` ("macOS") or `navigator.platform`
 * ("MacIntel", "iPad") report it. Anything not Apple's is "other".
 */
export function gridPlatformFromName(name: string): GridPlatform {
  return APPLE_PLATFORM.test(name) ? "mac" : "other";
}

/** A port that always answers the same platform: for tests, the server, and a consumer that knows. */
export function staticGridPlatform(platform: GridPlatform): GridPlatformPort {
  return { platform: (): GridPlatform => platform };
}
