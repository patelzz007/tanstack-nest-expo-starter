import { Stack } from "expo-router";
import type { ReactElement } from "react";

/** The list is always the stack's first screen, even when a link opens one todo: going back lands on it. */
const TODOS_STACK_SETTINGS = { anchor: "index" };

// Expo Router reads the stack's settings from this exact export name.
export { TODOS_STACK_SETTINGS as unstable_settings };

/** The todos: the list, then one of them. The list stays open underneath, so its live updates reach both. */
export default function TodosLayout(): ReactElement {
  return <Stack screenOptions={{ headerShown: false }} />;
}
