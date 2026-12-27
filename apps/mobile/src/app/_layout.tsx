import "../global.css";
import { Stack } from "expo-router";
import type { ReactElement } from "react";

import { useAppFonts } from "../fonts";

/** The root navigator, shown once the fonts are ready. Screens draw their own headings, so the native header is off. */
export default function RootLayout(): ReactElement | null {
  if (!useAppFonts()) return null;
  return <Stack screenOptions={{ headerShown: false }} />;
}
