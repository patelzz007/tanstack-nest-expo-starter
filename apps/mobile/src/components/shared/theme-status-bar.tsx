// The status bar's icons for the app's theme: dark icons over a light theme, light ones over a dark theme. It is the
// root's entry in React Native's status bar stack, so a screen that asks for other icons over its own header (the auth
// screens' dark one) has them while it is shown, and the theme's come back once it is gone. Without it the stack falls
// back to the platform default, which on Android is light icons, white on the light theme's background.
import { isDarkTheme } from "@repo/tokens";
import type { ReactElement } from "react";
import { StatusBar } from "react-native";
import { useUniwind } from "uniwind";

/** The status bar for the theme in use; it follows a change of theme at once. */
export function ThemeStatusBar(): ReactElement {
  const { theme } = useUniwind();
  return <StatusBar barStyle={isDarkTheme(theme) ? "light-content" : "dark-content"} />;
}
