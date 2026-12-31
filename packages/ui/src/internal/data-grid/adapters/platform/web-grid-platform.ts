// The browser's adapter of the keyboard's `GridPlatformPort` (answer 51): Cmd on macOS, iPadOS and iOS, Ctrl elsewhere.
// It reads `navigator.userAgentData.platform` where the browser has it, else `navigator.platform`, each time it is
// asked (a key press), never at import, so a server render never touches `navigator`. On the server it says "other".

import { gridPlatformFromName, isBrowserRuntime, type GridPlatform, type GridPlatformPort } from "@repo/ui-kit-logic";
import { z } from "zod";

/** The one field of `navigator.userAgentData` this reads; browsers without it (Safari, Firefox) leave it out. */
const UserAgentDataSchema = z.object({ platform: z.string().min(1) });

/** The browser's platform name, or "" on the server. */
function platformName(): string {
  if (!isBrowserRuntime()) {
    return "";
  }
  const data = UserAgentDataSchema.safeParse(Reflect.get(window.navigator, "userAgentData"));
  return data.success ? data.data.platform : window.navigator.platform;
}

/** The browser's keyboard convention. */
export const webGridPlatform: GridPlatformPort = {
  platform: (): GridPlatform => gridPlatformFromName(platformName()),
};
