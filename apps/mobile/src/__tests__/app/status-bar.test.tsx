// The status bar's icons follow the app's theme, and come back to it once the auth screens' dark header has gone.
import { render } from "@testing-library/react-native";
import { StatusBar } from "react-native";

import * as mockUniwindDefaults from "../../../../../packages/ui-native/test/uniwind-mock";
import { TEST_PASSWORD, landsOn, openAt, press, type } from "../../../test/auth/auth-screens";
import { ThemeStatusBar } from "../../components/shared/theme-status-bar";

const mockTheme = { name: "light" };

jest.mock("uniwind", () => ({
  ...mockUniwindDefaults,
  useUniwind: (): { readonly theme: string; readonly hasAdaptiveThemes: boolean } => ({
    theme: mockTheme.name,
    hasAdaptiveThemes: true,
  }),
}));

// A phone whose screens are drawn under the status bar, as a build of the app is: the auth header is under the bar.
jest.mock("react-native-safe-area-context", () => ({
  ...jest.requireActual<typeof import("react-native-safe-area-context")>("react-native-safe-area-context"),
  useSafeAreaInsets: (): { readonly top: number; readonly right: number; readonly bottom: number; readonly left: number } => ({
    top: 47,
    right: 0,
    bottom: 34,
    left: 0,
  }),
}));

afterEach((): void => {
  mockTheme.name = "light";
});

describe("the status bar", () => {
  it.each([
    ["light", "dark-content"],
    ["dark", "light-content"],
    ["nord", "light-content"],
    ["harbour", "light-content"],
  ])("draws icons that read on the %s theme", async (theme: string, barStyle: string) => {
    mockTheme.name = theme;
    const pushed = jest.spyOn(StatusBar, "pushStackEntry");

    await render(<ThemeStatusBar />);

    expect(pushed).toHaveBeenCalledWith(expect.objectContaining({ barStyle }));
  });

  it("gives the theme's icons back once signing in has left the auth screens", async () => {
    const pushed = jest.spyOn(StatusBar, "pushStackEntry");
    const popped = jest.spyOn(StatusBar, "popStackEntry");
    const app = await openAt("/auth/login");
    expect(pushed).toHaveBeenCalledWith(expect.objectContaining({ barStyle: "dark-content" }));
    expect(pushed).toHaveBeenCalledWith(expect.objectContaining({ barStyle: "light-content" }));

    await type("Email", "alex@example.com");
    await type("Password", TEST_PASSWORD);
    await press("Sign in");
    await landsOn(app, "/");

    // The stack keeps each entry's style as `{ value }`: the sheet's went, the root's stayed.
    const styles = popped.mock.calls.map(([entry]) => entry.barStyle?.value);
    expect(styles).toContain("light-content");
    expect(styles).not.toContain("dark-content");
  });
});
