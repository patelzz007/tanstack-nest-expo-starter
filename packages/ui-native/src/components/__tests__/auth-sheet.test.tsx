import { render, screen } from "@testing-library/react-native";
import * as React from "react";
import { StatusBar, StyleSheet, Text, TextInput } from "react-native";
import { type Metrics, SafeAreaProvider } from "react-native-safe-area-context";

import { AuthSheet, type AuthSheetInstance, HEADER_TOP_PADDING, KEYBOARD_GAP, SHEET_BOTTOM_PADDING } from "../auth-sheet";
import { BrandMark } from "../brand-mark";

/** A phone with a notch and a home indicator, held in landscape so the side insets show too. */
const PHONE_METRICS: Metrics = {
  frame: { x: 0, y: 0, width: 844, height: 390 },
  insets: { top: 47, right: 44, bottom: 34, left: 44 },
};

function onPhone(sheet: React.JSX.Element): React.JSX.Element {
  return <SafeAreaProvider initialMetrics={PHONE_METRICS}>{sheet}</SafeAreaProvider>;
}

describe("AuthSheet", () => {
  it("shows the product's name, the screen's line and the screen's content on the sheet", async () => {
    await render(
      onPhone(
        <AuthSheet title="TanStack Nest Expo" tagline="Sign in to pick up where you left off." testID="auth">
          <Text>Welcome back</Text>
        </AuthSheet>,
      ),
    );

    expect(screen.getByText("TanStack Nest Expo")).toBeOnTheScreen();
    expect(screen.getByText("Sign in to pick up where you left off.")).toBeOnTheScreen();
    expect(screen.getByText("Welcome back")).toBeOnTheScreen();
    expect(screen.getByTestId("auth-sheet")).toContainElement(screen.getByText("Welcome back"));
    expect(screen.getByTestId("auth-sheet")).not.toContainElement(screen.getByText("TanStack Nest Expo"));
  });

  it("draws the dark brand panel above a rounded sheet on the theme's background", async () => {
    await render(
      onPhone(
        <AuthSheet title="Name" testID="auth">
          <Text>Body</Text>
        </AuthSheet>,
      ),
    );

    expect(screen.getByTestId("auth")).toHaveProp("className", expect.stringContaining("bg-auth-panel"));
    const sheet = String(screen.getByTestId("auth-sheet").props.className);
    expect(sheet).toContain("rounded-t-3xl");
    expect(sheet).toContain("bg-background");
    expect(screen.getByText("Name")).toHaveProp("className", expect.stringContaining("text-auth-panel-foreground"));
  });

  it("puts the caller's mark above the name, and leaves the line and mark out when not given", async () => {
    await render(
      onPhone(
        <AuthSheet title="Name" mark={<BrandMark variant="tile" size="lg" live label="Brand" />}>
          <Text>Body</Text>
        </AuthSheet>,
      ),
    );
    expect(screen.getByRole("image", { name: "Brand" })).toBeOnTheScreen();

    await render(
      onPhone(
        <AuthSheet title="Name" testID="auth">
          <Text>Body</Text>
        </AuthSheet>,
      ),
    );
    expect(screen.queryByRole("image")).toBeNull();
    expect(screen.getAllByText(/./u).map((text) => String(text.props.children))).toStrictEqual(["Name", "Body"]);
  });

  it("keeps the header below the status bar, the sheet above the home indicator and the content clear of the notch", async () => {
    await render(
      onPhone(
        <AuthSheet title="Name" testID="auth">
          <Text testID="body">Body</Text>
        </AuthSheet>,
      ),
    );

    expect(StyleSheet.flatten(screen.getByTestId("auth-header").props.style)).toMatchObject({
      paddingTop: PHONE_METRICS.insets.top + HEADER_TOP_PADDING,
    });
    expect(StyleSheet.flatten(screen.getByTestId("auth-sheet").props.style)).toMatchObject({
      paddingBottom: PHONE_METRICS.insets.bottom + SHEET_BOTTOM_PADDING,
    });
    const column = screen.getByTestId("body").parent?.parent;
    expect(StyleSheet.flatten(column?.props.style)).toMatchObject({
      paddingLeft: PHONE_METRICS.insets.left,
      paddingRight: PHONE_METRICS.insets.right,
    });
  });

  it("keeps room above the mark in a window drawn below the status bar, so its live dot is not cut off", async () => {
    const belowStatusBar = { ...PHONE_METRICS, insets: { top: 0, right: 0, bottom: 0, left: 0 } };
    await render(
      <SafeAreaProvider initialMetrics={belowStatusBar}>
        <AuthSheet title="Name" testID="auth">
          <Text>Body</Text>
        </AuthSheet>
      </SafeAreaProvider>,
    );

    expect(StyleSheet.flatten(screen.getByTestId("auth-header").props.style)).toMatchObject({ paddingTop: HEADER_TOP_PADDING });
    expect(HEADER_TOP_PADDING).toBeGreaterThan(0);
  });

  it("leaves the status bar to the app when the header is not under it", async () => {
    const pushed = jest.spyOn(StatusBar, "pushStackEntry");
    const belowStatusBar = { ...PHONE_METRICS, insets: { top: 0, right: 0, bottom: 0, left: 0 } };
    await render(
      <SafeAreaProvider initialMetrics={belowStatusBar}>
        <AuthSheet title="Name">
          <Text>Body</Text>
        </AuthSheet>
      </SafeAreaProvider>,
    );

    expect(pushed).not.toHaveBeenCalled();
  });

  it("scrolls header and sheet as one piece, keeping a focused field and its error above the keyboard", async () => {
    await render(
      onPhone(
        <AuthSheet title="Name" testID="auth">
          <TextInput accessibilityLabel="Email" />
        </AuthSheet>,
      ),
    );

    const scroll = screen.getByTestId("auth-scroll");
    expect(scroll).toHaveProp("bottomOffset", KEYBOARD_GAP);
    expect(scroll).toHaveProp("keyboardShouldPersistTaps", "handled");
    expect(scroll).toContainElement(screen.getByText("Name"));
    expect(scroll).toContainElement(screen.getByLabelText("Email"));
    expect(KEYBOARD_GAP).toBeGreaterThanOrEqual(44);
  });

  it("asks for light status bar icons over the always-dark header", async () => {
    const pushed = jest.spyOn(StatusBar, "pushStackEntry");
    await render(
      onPhone(
        <AuthSheet title="Name">
          <Text>Body</Text>
        </AuthSheet>,
      ),
    );

    expect(pushed).toHaveBeenCalledWith(expect.objectContaining({ barStyle: "light-content" }));
  });

  it("hides the panel's decoration from screen readers and touches", async () => {
    await render(
      onPhone(
        <AuthSheet title="Name" testID="auth">
          <Text>Body</Text>
        </AuthSheet>,
      ),
    );

    const decoration = screen
      .getByTestId("auth", { includeHiddenElements: true })
      .queryAll((instance): boolean => instance.props.accessibilityElementsHidden === true);
    expect(decoration).toHaveLength(4);
    for (const shape of decoration) {
      expect(shape).toHaveProp("pointerEvents", "none");
      expect(shape).toHaveProp("importantForAccessibility", "no-hide-descendants");
    }
  });

  it("keeps a phone-width column, merges the caller's className last and forwards the scroll view's ref", async () => {
    const ref = React.createRef<AuthSheetInstance>();
    await render(
      onPhone(
        <AuthSheet ref={ref} title="Name" className="gap-6">
          <Text testID="body">Body</Text>
        </AuthSheet>,
      ),
    );

    const column = String(screen.getByTestId("body").parent?.props.className);
    expect(column).toContain("max-w-lg");
    expect(column).toContain("gap-6");
    expect(column).not.toContain("gap-4");
    expect(ref.current).not.toBeNull();
  });

  it("names no parts when it has no test ID", async () => {
    await render(
      onPhone(
        <AuthSheet title="Name">
          <Text>Body</Text>
        </AuthSheet>,
      ),
    );

    expect(screen.queryByTestId("undefined-sheet")).toBeNull();
    expect(screen.getByText("Body")).toBeOnTheScreen();
  });
});
