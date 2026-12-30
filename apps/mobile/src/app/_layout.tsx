import "../global.css";
import { Stack } from "expo-router";
import type { ReactElement } from "react";
import { View } from "react-native";
import { KeyboardProvider } from "react-native-keyboard-controller";
import { SafeAreaProvider, useSafeAreaInsets } from "react-native-safe-area-context";

import { OfflineBanner } from "../components/offline-banner";
import { ToastProvider } from "../features/toast/facade";
import { ToastHost } from "../features/toast/toast-host";
import { useAppFonts } from "../fonts";
import { AppDataProvider } from "../runtime/app-data-provider";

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
          <AppDataProvider>
            <View className="flex-1 bg-background">
              <OfflineBanner />
              {/* Measures again for the screens: under the banner, the status bar no longer covers them. */}
              <SafeAreaProvider>
                <Stack screenOptions={{ headerShown: false }} />
              </SafeAreaProvider>
            </View>
          </AppDataProvider>
          <AppToasts />
        </ToastProvider>
      </KeyboardProvider>
    </SafeAreaProvider>
  );
}
