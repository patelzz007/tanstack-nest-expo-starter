import { readFileSync } from "node:fs";
import { join } from "node:path";

import { cleanup, render, screen } from "@testing-library/react";
import type { ReactElement, ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import RootLayout from "../src/app/_layout";
import HomeScreen from "../src/app/index";
import { APP_FONTS } from "../src/fonts";

vi.mock("react-native", () => ({
  View: ({ children }: { children: ReactNode }): ReactElement => <div>{children}</div>,
  Text: ({ children }: { children: ReactNode }): ReactElement => <span>{children}</span>,
}));

vi.mock("expo-router", () => ({
  Stack: ({ screenOptions }: { screenOptions: { headerShown: boolean } }): ReactElement => (
    <nav>{screenOptions.headerShown ? "with header" : "without header"}</nav>
  ),
}));

const useFontsMock = vi.hoisted(() => vi.fn<(fonts: Readonly<Record<string, number>>) => [boolean, Error | null]>());

vi.mock("expo-font", () => ({ useFonts: useFontsMock }));

// The font packages export a bundled file, which only Metro can load.
vi.mock("@expo-google-fonts/bricolage-grotesque/600SemiBold", () => ({ BricolageGrotesque_600SemiBold: 1 }));
vi.mock("@expo-google-fonts/geist/400Regular", () => ({ Geist_400Regular: 2 }));
vi.mock("@expo-google-fonts/geist/500Medium", () => ({ Geist_500Medium: 3 }));
vi.mock("@expo-google-fonts/geist/600SemiBold", () => ({ Geist_600SemiBold: 4 }));
vi.mock("@expo-google-fonts/geist/700Bold", () => ({ Geist_700Bold: 5 }));
vi.mock("@expo-google-fonts/geist-mono/400Regular", () => ({ GeistMono_400Regular: 6 }));
vi.mock("@expo-google-fonts/jetbrains-mono/400Regular", () => ({ JetBrainsMono_400Regular: 7 }));

beforeEach(() => {
  useFontsMock.mockReturnValue([true, null]);
});

afterEach(() => {
  cleanup();
});

describe("mobile screens", () => {
  it("navigates without the native header", () => {
    render(<RootLayout />);

    expect(screen.getByRole("navigation").textContent).toBe("without header");
  });

  it("waits for the fonts before showing a screen", () => {
    useFontsMock.mockReturnValue([false, null]);

    render(<RootLayout />);

    expect(screen.queryByRole("navigation")).toBeNull();
  });

  it("shows the screens with the system font when the fonts fail to load", () => {
    useFontsMock.mockReturnValue([false, new Error("no font")]);

    render(<RootLayout />);

    expect(screen.getByRole("navigation")).toBeDefined();
  });

  it("registers every family the stylesheet names", () => {
    const stylesheet = readFileSync(join(import.meta.dirname, "../src/global.css"), "utf8");
    const families = Array.from(
      stylesheet.matchAll(/--font-[a-z-]+: (?<family>\w+);/gu),
      (match): string => match.groups?.family ?? "",
    );

    expect(new Set(families)).toEqual(new Set(Object.keys(APP_FONTS)));
  });

  it("greets on the home screen", () => {
    render(<HomeScreen />);

    expect(screen.getByText("Mobile")).toBeDefined();
    expect(screen.getByText("Expo + Uniwind is ready.")).toBeDefined();
  });
});
