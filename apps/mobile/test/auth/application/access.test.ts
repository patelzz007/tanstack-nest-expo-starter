import { readdirSync } from "node:fs";
import { join, relative } from "node:path";

import { APP_SCREENS, isAppPath, returnToOrHome } from "../../../src/features/auth/application/access";

/** Where Expo Router reads the app's screens from. */
const ROUTES_DIR = join(__dirname, "../../../src/app");

/** Files that are not screens: layouts, and Expo Router's special files such as `+not-found`. */
const NOT_A_SCREEN = /(?:^|\/)(?:_layout|\+[^/]*)$/;

/** Every route file under `dir`, as Expo Router names its screen: `todos/[id]` is `/todos/[id]`, `index` its folder. */
function screensIn(dir: string): readonly string[] {
  return readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((entry): boolean => entry.isFile() && /\.tsx?$/.test(entry.name))
    .map((entry): string => relative(dir, join(entry.parentPath, entry.name)).replace(/\.tsx?$/, ""))
    .filter((file: string): boolean => !NOT_A_SCREEN.test(file))
    .map((file: string): string => `/${file}`.replace(/\/\([^)]+\)/g, "").replace(/\/index$/, "") || "/");
}

describe("the app's screens", () => {
  it("are the route files under src/app, no more and no fewer", () => {
    expect(new Set(APP_SCREENS)).toEqual(new Set(screensIn(ROUTES_DIR)));
  });

  it.each([
    "/",
    "/account",
    "/account/two-factor",
    "/todos/42",
    "/showcase/button",
    "/showcase/button/docs",
    "/todos?done=true",
    "/account#passkeys",
  ])("open %s", (path: string) => {
    expect(isAppPath(path)).toBe(true);
  });

  it.each(["/settings", "/profile", "/todos/42/edit", "/showcase/button/docs/more", "/account/", "", "account"])(
    "do not open %s",
    (path: string) => {
      expect(isAppPath(path)).toBe(false);
    },
  );

  it("send a returnTo that names no screen to the home, rather than to Expo Router's not found", () => {
    expect(returnToOrHome("/settings")).toBe("/");
    expect(returnToOrHome("/todos/7")).toBe("/todos/7");
  });
});
