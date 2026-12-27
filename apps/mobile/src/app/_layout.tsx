import "../global.css";
import { Stack } from "expo-router";
import type { ReactElement } from "react";

/** The root navigator. Screens draw their own headings, so the native header is off. */
export default function RootLayout(): ReactElement {
  return <Stack screenOptions={{ headerShown: false }} />;
}
