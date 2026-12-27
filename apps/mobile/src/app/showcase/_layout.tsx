import { Stack } from "expo-router";
import type { ReactElement } from "react";

/** The index is always the stack's first screen, even when a component is opened by a link: going back lands on it. */
const SHOWCASE_STACK_SETTINGS = { anchor: "index" };

// Expo Router reads the stack's settings from this exact export name.
export { SHOWCASE_STACK_SETTINGS as unstable_settings };

/** The component gallery: the index, then a component's screen and its docs. */
export default function ShowcaseLayout(): ReactElement {
  return <Stack screenOptions={{ headerShown: false }} />;
}
