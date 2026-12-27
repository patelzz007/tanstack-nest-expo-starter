import "../global.css";
import { Stack } from "expo-router";
import type { ReactElement } from "react";
import { KeyboardProvider } from "react-native-keyboard-controller";
import { SafeAreaProvider, useSafeAreaInsets } from "react-native-safe-area-context";

import { ToastProvider } from "../features/toast/facade";
import { ToastHost } from "../features/toast/toast-host";
import { useAppFonts } from "../fonts";

/** The toast, clear of the status bar and the home indicator. */
function AppToasts(): ReactElement {
  const insets = useSafeAreaInsets();
  return <ToastHost top={insets.top} bottom={insets.bottom} />;
}

/** The root navigator, shown once the fonts are ready. Screens draw their own headings, so the native header is off. */
export default function RootLayout(): ReactElement | null {
  if (!useAppFonts()) return null;
  return (
    <SafeAreaProvider>
      <KeyboardProvider>
        <ToastProvider>
          <Stack screenOptions={{ headerShown: false }} />
          <AppToasts />
        </ToastProvider>
      </KeyboardProvider>
    </SafeAreaProvider>
  );
}
