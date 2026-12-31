import { PROJECT_DISPLAY_NAME } from "@repo/tokens/project-identity";
// The words and icons of the web app's brand panel, beside every /auth page on wide screens. Admin has its own.
import type { AuthLayoutPoint } from "@repo/ui/components/auth-layout";
import type { ThemeToggleButtonLabels } from "@repo/ui/components/theme-toggle-button";
import { ShieldCheckIcon, SmartphoneIcon, ZapIcon } from "lucide-react";

/** What the brand panel says. */
export const BRAND_COPY = {
  brandName: PROJECT_DISPLAY_NAME,
  headline: "One account, everywhere you work.",
  // No year: a fixed one goes stale, and one read from the clock can differ between the server and the browser.
  footer: `© ${PROJECT_DISPLAY_NAME}`,
};

/** The panel's three points. */
export const BRAND_POINTS: readonly AuthLayoutPoint[] = [
  {
    icon: <ShieldCheckIcon />,
    tone: "success",
    title: "Secure by default",
    description: "Passkeys and two-factor authentication.",
  },
  {
    icon: <ZapIcon />,
    tone: "warning",
    title: "No password needed",
    description: "Sign in with a link or a provider you use.",
  },
  { icon: <SmartphoneIcon />, tone: "info", title: "Every device", description: "One account for web, admin and mobile." },
];

/** The theme button's names, which say what a press does. */
export const THEME_TOGGLE_LABELS: ThemeToggleButtonLabels = {
  unresolved: "Change the theme",
  switchTo: { light: "Switch to the light theme", dark: "Switch to the dark theme", nord: "Switch to the Nord theme" },
};
