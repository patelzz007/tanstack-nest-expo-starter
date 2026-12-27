// ============================================
// source.ts — the complete token source the generator reads
// ============================================

import { ADMIN_THEME_OVERRIDES } from "./admin-theme.ts";
import { LAYOUT } from "./layout.ts";
import { MOBILE_COMPONENT_COLORS, MOBILE_THEME_OVERRIDES } from "./mobile-theme.ts";
import { MOBILE_RADII, MOBILE_TYPE_SCALE } from "./mobile-typography.ts";
import { MOTION } from "./motion.ts";
import { PALETTE } from "./palette.ts";
import { RADIUS } from "./radius.ts";
import type { TokenSource } from "./schema.ts";
import { SHARED_COLORS, THEMES } from "./semantic.ts";
import { TAILWIND_THEME } from "./tailwind-theme.ts";
import { TYPOGRAPHY } from "./typography.ts";

export const TOKEN_SOURCE: TokenSource = {
  palette: PALETTE,
  themes: THEMES,
  sharedColors: SHARED_COLORS,
  radius: RADIUS,
  typography: TYPOGRAPHY,
  layout: LAYOUT,
  motion: MOTION,
  tailwindTheme: TAILWIND_THEME,
  mobileThemeOverrides: MOBILE_THEME_OVERRIDES,
  mobileComponentColors: MOBILE_COMPONENT_COLORS,
  mobileTypeScale: MOBILE_TYPE_SCALE,
  mobileRadii: MOBILE_RADII,
  adminThemeOverrides: ADMIN_THEME_OVERRIDES,
};
