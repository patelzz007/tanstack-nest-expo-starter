// ============================================
// @repo/tokens — the design token source
// ============================================
// Most consumers want the generated CSS (`@repo/tokens/web.css`,
// `/mobile.css`, `/palette.css`). This entry is for code that needs a token's
// value in JavaScript (a chart, a native API such as the status bar colour):
// the typed token data and `resolveColorToken` for a theme's final colour.
// Importing it pulls in no runtime dependency.

export type { BrandMarkFacet, BrandMarkFacetName } from "./brand.ts";
export { BRAND_MARK_FACETS, BRAND_MARK_SIZE, BRAND_MARK_VIEW_BOX, BRAND_NAME } from "./brand.ts";
export { PROJECT_DISPLAY_NAME, PROJECT_SLUG } from "./project-identity.ts";
export type { DiagramColorVariable } from "./diagram.ts";
export { DIAGRAM_COLOR_TOKENS } from "./diagram.ts";
export { LAYOUT } from "./layout.ts";
export { MOTION } from "./motion.ts";
export { PALETTE } from "./palette.ts";
export { RADIUS, RADIUS_SCALE } from "./radius.ts";
export type { SkeletonMotion, SkeletonSheen } from "./skeleton.ts";
export { SKELETON_MOTION } from "./skeleton.ts";
export type { ColorLookups, ColorSource } from "./resolve.ts";
export {
  ColorReferenceCycleError,
  createColorLookups,
  resolveColorToken,
  resolveColorValue,
  UnknownColorTokenError,
  UnknownPaletteStepError,
} from "./resolve.ts";
export type {
  ColorLiteral,
  ColorTokenName,
  ColorValue,
  Layout,
  Motion,
  Palette,
  PaletteScale,
  PaletteStep,
  Radius,
  RadiusScale,
  SharedColorName,
  SharedColors,
  TailwindTheme,
  Theme,
  MobileOnlyThemeName,
  MobileThemeName,
  ThemeName,
  ThemeRole,
  Themes,
  TokenSource,
  Typography,
  MobileRadii,
  MobileRadiusName,
  MobileTextRole,
  MobileTextStyle,
  MobileTypeScale,
} from "./schema.ts";
export { DARK_THEME, LIGHT_THEME, NORD_THEME, SHARED_COLORS, THEMES } from "./semantic.ts";
export { MOBILE_RADII, MOBILE_TYPE_SCALE } from "./mobile-typography.ts";
export { TOKEN_SOURCE } from "./source.ts";
export { formatSrgbHex } from "./generator/srgb-hex.ts";
export { DARK_THEME_NAMES, isDarkTheme, MOBILE_ONLY_THEME_NAMES, nextThemeName, THEME_NAMES } from "./theme-names.ts";
export { TAILWIND_THEME } from "./tailwind-theme.ts";
export { TYPOGRAPHY } from "./typography.ts";
