import type { GeneratedFileName } from "../schema.ts";

/** A generated file and the path, from the repository root, of the copy an app serves. */
export interface GeneratedCopy {
  readonly fileName: GeneratedFileName;
  readonly copy: string;
}

/**
 * The icons and launch assets the apps commit copies of: web takes the blue icon set, admin and docs the default,
 * so the two apps are told apart in a row of tabs.
 */
export const GENERATED_COPIES: readonly GeneratedCopy[] = [
  { fileName: "favicon-blue.svg", copy: "apps/web/public/favicon.svg" },
  { fileName: "favicon-blue.ico", copy: "apps/web/public/favicon.ico" },
  { fileName: "apple-touch-icon-blue.png", copy: "apps/web/public/apple-touch-icon.png" },
  { fileName: "favicon.svg", copy: "apps/admin/public/favicon.svg" },
  { fileName: "favicon.ico", copy: "apps/admin/public/favicon.ico" },
  { fileName: "apple-touch-icon.png", copy: "apps/admin/public/apple-touch-icon.png" },
  { fileName: "favicon.svg", copy: "apps/docs/public/favicon.svg" },
  { fileName: "favicon.ico", copy: "apps/docs/public/favicon.ico" },
  { fileName: "apple-touch-icon.png", copy: "apps/docs/public/apple-touch-icon.png" },
  { fileName: "app-icon.png", copy: "apps/mobile/assets/app-icon.png" },
  { fileName: "splash-icon.png", copy: "apps/mobile/assets/splash-icon.png" },
  { fileName: "launch-colors.json", copy: "apps/mobile/assets/launch-colors.json" },
];
