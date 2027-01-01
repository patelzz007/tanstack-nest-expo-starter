// The data grid's reference screens (spec §11.7, ADR-0041 draft): one list of showcase examples, each taken in the
// themes, viewports and densities it names. reference-screens.visual.ts takes a screenshot of each combination and
// compares it with its committed baseline, and runs axe over each screen in each theme. Add a screen here; nothing else
// needs to change. Keep this file plain data and pure functions: the unit tests import it without a browser.

import type { ThemeName } from "@repo/tokens";
import type { GridDensity } from "@repo/ui/components/data-table";

/** The kinds of screen spec §11.7 asks a reference for. A screen names every kind it stands for. */
export type ReferenceKind =
  | "light-theme"
  | "dark-theme"
  | "compact-density"
  | "default-density"
  | "spacious-density"
  | "grouped"
  | "analytics"
  | "spreadsheet-selection"
  | "editing"
  | "empty-loading-error"
  | "mobile"
  | "pinned-columns"
  | "sticky-header";

/** The screen sizes a reference is taken at: a wide and a narrow desktop, and a phone. */
export type VisualViewport = "desktop-wide" | "desktop-narrow" | "mobile";

/** One screen size: its CSS pixels, and whether the browser behaves as a phone (touch, mobile meta viewport). */
export interface ViewportSize {
  readonly width: number;
  readonly height: number;
  readonly mobile: boolean;
}

/** The fixed viewport list. Every screenshot is taken at a device scale factor of 1. */
export const VIEWPORTS: Readonly<Record<VisualViewport, ViewportSize>> = {
  "desktop-wide": { width: 1440, height: 900, mobile: false },
  "desktop-narrow": { width: 1024, height: 768, mobile: false },
  mobile: { width: 390, height: 844, mobile: true },
};

/** The viewports in the order the suite runs them. */
export const VIEWPORT_ORDER: readonly VisualViewport[] = ["desktop-wide", "desktop-narrow", "mobile"];

/** Where an example lives in the admin showcase: `/components/<family>/<part>#<anchor>`. */
export interface ShowcaseExample {
  /** The component's slug, such as `data-table`. */
  readonly family: string;
  /** The page's part (its group in `features.json`, in kebab case), such as `basics`. */
  readonly part: string;
  /** The example's anchor on that page (its label in kebab case), such as `overview`. */
  readonly anchor: string;
}

/** One reference screen: an example and the variants it is taken in. */
export interface ReferenceScreen {
  /** Kebab case and unique: the stem of every baseline taken of this screen. */
  readonly name: string;
  /** The §11.7 kinds this screen stands for. */
  readonly kinds: readonly ReferenceKind[];
  readonly example: ShowcaseExample;
  readonly themes: readonly ThemeName[];
  readonly viewports: readonly VisualViewport[];
  /**
   * The densities to pick in the example's own density menu, one screenshot each. Absent, the example is taken as it
   * opens, and needs no density menu.
   */
  readonly densities?: readonly GridDensity[];
  /** What the screenshot shows: the example's preview (the default), or the viewport as the reader sees it, for sticky and fixed parts. */
  readonly target?: "example" | "page";
  /** CSS selectors of regions that change between runs (a clock, a live counter), painted over in every screenshot. */
  readonly masks?: readonly string[];
}

/**
 * The DataTable density menu's copy in its default English (`DEFAULT_DENSITY_LABELS`, which a unit test checks this
 * against). Kept here as plain text so the browser suite never loads the component entry.
 */
export const DENSITY_MENU: { readonly trigger: string; readonly names: Readonly<Record<GridDensity, string>> } = {
  trigger: "Density",
  names: { compact: "Compact", default: "Default", spacious: "Spacious" },
};

/** One screenshot: a screen in one theme, at one viewport, in one density (or as it opens). */
export interface ReferenceShot {
  readonly screen: ReferenceScreen;
  readonly theme: ThemeName;
  readonly viewport: VisualViewport;
  readonly density: GridDensity | undefined;
  /** The baseline's name without the platform suffix, such as `data-table-overview-light-desktop-wide.png`. */
  readonly fileName: string;
}

/** The reference screens. The data grid's phases add theirs here, with the kinds they stand for. */
export const REFERENCE_SCREENS: readonly ReferenceScreen[] = [
  {
    name: "data-table-overview",
    kinds: ["light-theme", "dark-theme", "default-density"],
    example: { family: "data-table", part: "basics", anchor: "overview" },
    themes: ["light", "dark"],
    viewports: ["desktop-wide"],
  },
  {
    name: "data-table-layout",
    kinds: ["compact-density", "default-density", "spacious-density", "sticky-header"],
    example: { family: "data-table", part: "columns-and-layout", anchor: "layout" },
    themes: ["light"],
    viewports: ["desktop-wide"],
    densities: ["compact", "default", "spacious"],
  },
  {
    // Opens with a column pinned at each side; at the narrow viewport the middle columns scroll between them.
    name: "data-table-pinning",
    kinds: ["pinned-columns"],
    example: { family: "data-table", part: "free-examples", anchor: "pinned-columns" },
    themes: ["light"],
    viewports: ["desktop-narrow"],
  },
  {
    name: "data-table-mobile-cards",
    kinds: ["mobile"],
    example: { family: "data-table", part: "columns-and-layout", anchor: "mobile-cards" },
    themes: ["light", "dark"],
    viewports: ["mobile"],
  },
  {
    // The example opens on its first load; the empty and error states need a click the suite does not make.
    name: "data-table-states",
    kinds: ["empty-loading-error"],
    example: { family: "data-table", part: "basics", anchor: "loading-empty-error" },
    themes: ["light"],
    viewports: ["desktop-wide"],
  },
  {
    name: "data-table-grouping",
    kinds: ["grouped"],
    example: { family: "data-table", part: "row-structure", anchor: "grouping" },
    themes: ["light"],
    viewports: ["desktop-wide"],
  },
  {
    name: "data-table-kpis",
    kinds: ["analytics"],
    example: { family: "data-table", part: "recipes-analytics", anchor: "kpis-with-sparklines" },
    themes: ["light", "dark"],
    viewports: ["desktop-wide"],
  },
  {
    // The first cell is the selection as the sheet opens (`selection: null`).
    name: "spreadsheet-overview",
    kinds: ["spreadsheet-selection"],
    example: { family: "spreadsheet", part: "basics", anchor: "overview" },
    themes: ["light", "dark"],
    viewports: ["desktop-wide"],
  },
];

/** The screen's name is kebab case, as a baseline's file name must be. */
const KEBAB_CASE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** Every screenshot of `screens`, in order. Throws for a badly named screen and for two shots of the same name. */
export function referenceShots(screens: readonly ReferenceScreen[]): ReferenceShot[] {
  const shots = screens.flatMap((screen): ReferenceShot[] => {
    if (!KEBAB_CASE.test(screen.name)) throw new Error(`The reference screen "${screen.name}" is not named in kebab case.`);
    const densities: readonly (GridDensity | undefined)[] = screen.densities ?? [undefined];
    return screen.themes.flatMap((theme): ReferenceShot[] =>
      screen.viewports.flatMap((viewport): ReferenceShot[] =>
        densities.map((density): ReferenceShot => ({
          screen,
          theme,
          viewport,
          density,
          fileName: `${[screen.name, theme, viewport, density].filter((part) => part !== undefined).join("-")}.png`,
        })),
      ),
    );
  });
  const seen = new Set<string>();
  for (const shot of shots) {
    // Two shots of one name would overwrite each other's baseline.
    if (seen.has(shot.fileName)) throw new Error(`Two reference shots are named ${shot.fileName}.`);
    seen.add(shot.fileName);
  }
  return shots;
}

/** One axe scan: a screen in one theme, at the first of its viewports. Contrast differs by theme, so each is scanned. */
export interface AccessibilityScan {
  readonly screen: ReferenceScreen;
  readonly theme: ThemeName;
  readonly viewport: VisualViewport;
  /** The test's title, such as `data-table-overview in dark`. */
  readonly title: string;
}

/** The axe scans of `screens`: each screen in each of its themes. A screen without a viewport is not scanned. */
export function accessibilityScans(screens: readonly ReferenceScreen[]): AccessibilityScan[] {
  return screens.flatMap((screen): AccessibilityScan[] => {
    const viewport = screen.viewports.at(0);
    if (viewport === undefined) return [];
    return screen.themes.map((theme): AccessibilityScan => ({ screen, theme, viewport, title: `${screen.name} in ${theme}` }));
  });
}

/** The showcase path that opens `example`, scrolled to it. */
export function examplePath({ family, part, anchor }: ShowcaseExample): string {
  return `/components/${family}/${part}#${anchor}`;
}
