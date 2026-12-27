// The app's typefaces, bundled with it. Each weight is imported by path, so only these files are bundled.

import { BricolageGrotesque_600SemiBold } from "@expo-google-fonts/bricolage-grotesque/600SemiBold";
import { GeistMono_400Regular } from "@expo-google-fonts/geist-mono/400Regular";
import { Geist_400Regular } from "@expo-google-fonts/geist/400Regular";
import { Geist_500Medium } from "@expo-google-fonts/geist/500Medium";
import { Geist_600SemiBold } from "@expo-google-fonts/geist/600SemiBold";
import { Geist_700Bold } from "@expo-google-fonts/geist/700Bold";
import { JetBrainsMono_400Regular } from "@expo-google-fonts/jetbrains-mono/400Regular";
import { useFonts } from "expo-font";

/** Every font file the app loads, by the family name it is registered under. Keep in step with global.css. */
export const APP_FONTS: Readonly<Record<string, number>> = {
  Geist_400Regular,
  Geist_500Medium,
  Geist_600SemiBold,
  Geist_700Bold,
  BricolageGrotesque_600SemiBold,
  GeistMono_400Regular,
  JetBrainsMono_400Regular,
};

/** `true` once the fonts are ready, or once loading failed: text then falls back to the system font. */
export function useAppFonts(): boolean {
  const [loaded, error] = useFonts(APP_FONTS);
  return loaded || error !== null;
}
