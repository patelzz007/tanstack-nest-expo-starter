import "../global.css";
import { Stack } from "expo-router";
import { type ReactElement, useState } from "react";
import { View } from "react-native";
import { KeyboardProvider } from "react-native-keyboard-controller";
import { SafeAreaProvider, useSafeAreaInsets } from "react-native-safe-area-context";

import { OfflineBanner } from "../components/offline-banner";
import { ThemeStatusBar } from "../components/theme-status-bar";
import { AuthRuntimeProvider } from "../features/auth/application/auth-runtime-provider";
import { createAuthRuntime } from "../features/auth/infrastructure/auth-runtime";
import { ToastProvider } from "../features/toast/facade";
import { ToastHost } from "../features/toast/toast-host";
import { useAppFonts } from "../fonts";
import { AppDataProvider } from "../runtime/app-data-provider";

/** The toast, clear of the status bar and the home indicator. */
function AppToasts(): ReactElement {
  const insets = useSafeAreaInsets();
  return <ToastHost top={insets.top} bottom={insets.bottom} />;
}

/**
 * The root navigator, shown once the fonts are ready. Screens draw their own headings, so the native header is off. The
 * auth runtime is made once per launch, so that what a launch remembers (such as an unlock) ends with it.
 */
export default function RootLayout(): ReactElement | null {
  const [auth] = useState(createAuthRuntime);
  if (!useAppFonts()) return null;
  return (
    <SafeAreaProvider>
      <KeyboardProvider>
        <ToastProvider>
          <AppDataProvider>
            <AuthRuntimeProvider runtime={auth}>
              <View className="flex-1 bg-background">
                <ThemeStatusBar />
                <OfflineBanner />
                {/* Measures again for the screens: under the banner, the status bar no longer covers them. */}
                <SafeAreaProvider>
                  <Stack screenOptions={{ headerShown: false }} />
                </SafeAreaProvider>
              </View>
            </AuthRuntimeProvider>
          </AppDataProvider>
          <AppToasts />
        </ToastProvider>
      </KeyboardProvider>
    </SafeAreaProvider>
  );
}
