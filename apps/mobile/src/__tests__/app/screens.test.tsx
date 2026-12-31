import { readFileSync } from "node:fs";
import { join } from "node:path";

import type * as Font from "expo-font";
import { fireEvent, screen, waitFor } from "expo-router/testing-library";

import { renderApp } from "../../../test/render-app";
import { APP_FONTS } from "../../fonts";

/** What loading the fonts answers; `null` loads them for real. */
let mockFonts: readonly [boolean, Error | null] | null = null;

jest.mock("expo-font", (): typeof Font => {
  const real = jest.requireActual<typeof Font>("expo-font");
  return { ...real, useFonts: (fonts) => (mockFonts === null ? real.useFonts(fonts) : [...mockFonts]) };
});

describe("the app", () => {
  beforeEach(() => {
    mockFonts = null;
  });

  it("opens the home screen at the root route without the native header", async () => {
    const app = await renderApp("/");

    expect(app.pathname()).toBe("/");
    expect(screen.getByText("Expo + Uniwind is ready.")).toBeOnTheScreen();
    const headers = screen.container.queryAll((instance): boolean => instance.type === "RNSScreenStackHeaderConfig");
    expect(headers).toHaveLength(1);
    expect(headers.at(0)).toHaveProp("hidden", true);
  });

  it("leads from the home screen into the component gallery", async () => {
    const app = await renderApp("/");

    await fireEvent.press(screen.getByRole("button", { name: "Component gallery" }));

    await waitFor((): void => {
      expect(app.pathname()).toBe("/showcase");
    });
  });

  it("waits for the fonts before showing a screen", async () => {
    mockFonts = [false, null];

    await renderApp("/");

    expect(screen.queryByText("Mobile")).toBeNull();
  });

  it("shows the screens with the system font when the fonts fail to load", async () => {
    mockFonts = [false, new Error("no font")];

    await renderApp("/");

    expect(screen.getByText("Mobile")).toBeOnTheScreen();
  });

  it("registers every family the stylesheet names", () => {
    const stylesheet = readFileSync(join(__dirname, "../../global.css"), "utf8");
    const families = Array.from(
      stylesheet.matchAll(/--font-[a-z-]+: (?<family>\w+);/gu),
      (match): string => match.groups?.["family"] ?? "",
    );

    expect(new Set(families)).toEqual(new Set(Object.keys(APP_FONTS)));
  });
});
