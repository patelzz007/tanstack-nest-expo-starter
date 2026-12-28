// ============================================
// admin-theme.ts — the admin panel's own theme layer
// ============================================
// The admin panel's dark theme is the phone app's graphite (GRAPHITE_DARK_THEME): the same object, so a change to
// one is a change to both. Its light and Nord themes stay the shared ones. render-web.ts writes these under
// `.dark .admin-app` in web.css; the web app never sees them.

import { GRAPHITE_DARK_THEME } from "./mobile-theme.ts";
import type { AdminThemeOverrides } from "./schema.ts";

export const ADMIN_THEME_OVERRIDES: AdminThemeOverrides = {
  dark: GRAPHITE_DARK_THEME,
};
