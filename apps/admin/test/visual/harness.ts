// What the visual suites do in the browser: open a showcase example in a theme, pick a density in its menu, take a
// screenshot against its baseline, and run axe over it. The page comes from the built admin app that
// playwright.config.ts previews; the screens to take are in screens.ts.

import { createRequire } from "node:module";

import { expect, type Locator, type Page } from "@playwright/test";
import type { ThemeName } from "@repo/tokens";
import type { GridDensity } from "@repo/ui/components/data-table";
import { z } from "zod";

import { DENSITY_MENU, examplePath, type ReferenceShot, type ShowcaseExample } from "./screens";

/** The moment every page sees as now (2026-01-15 10:00 in Kuala Lumpur), so that dates and "3 days ago" never move. */
export const FIXED_NOW = Date.UTC(2026, 0, 15, 2, 0, 0);

/** The key next-themes keeps the reader's theme under (`@repo/ui/components/theme-provider`, its default). */
const THEME_STORAGE_KEY = "theme";

/** The themes whose surfaces are dark, which the browser is told to prefer, as the toggle's reader would. */
const DARK_THEMES: ReadonlySet<ThemeName> = new Set<ThemeName>(["dark", "nord"]);

/** The axe-core that @repo/ui already depends on (no @axe-core/playwright, which is MPL-2.0), as a script to inject. */
const AXE_SCRIPT = createRequire(new URL("../../../../packages/ui/package.json", import.meta.url)).resolve("axe-core");

/** The WCAG 2.2 A and AA rules (answer 58). Best-practice rules such as `region` are page-level and left out. */
const WCAG_TAGS: readonly string[] = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

/** The impact levels that fail a scan, as in the kit's jsdom check (`packages/ui/test/axe.ts`). */
const FAILING_IMPACTS: ReadonlySet<string> = new Set(["serious", "critical"]);

/** The part of axe's answer a scan reads. `target` holds a selector per frame or shadow root, nested for the latter. */
const AxeViolationsSchema = z.array(
  z.object({
    id: z.string(),
    impact: z.string().nullish(),
    help: z.string(),
    nodes: z.array(z.object({ target: z.array(z.union([z.string(), z.array(z.string())])), html: z.string() })),
  }),
);

/** The axe-core API the injected script puts on `window`, as far as a scan calls it. */
interface AxeRunner {
  run(
    context: string,
    options: {
      readonly runOnly: { readonly type: "tag"; readonly values: readonly string[] };
      readonly resultTypes: ["violations"];
    },
  ): Promise<{ readonly violations: readonly object[] }>;
}

declare global {
  interface Window {
    /** Set by the injected axe-core script; absent until then. */
    axe?: AxeRunner;
  }
}

/** One problem axe found, in the same shape as the kit's jsdom check reports it. */
export interface AccessibilityViolation {
  readonly rule: string;
  readonly impact: string;
  readonly help: string;
  /** CSS selectors of the elements at fault. */
  readonly targets: readonly string[];
  /** The elements at fault, as HTML. */
  readonly html: readonly string[];
}

/** The selector of an example's preview on its showcase page: the live example, without its tabs and code. */
export function previewSelector({ anchor }: ShowcaseExample): string {
  return `[id="${anchor}"] [data-slot="feature-preview"]`;
}

/**
 * Opens `example` in `theme` at a fixed time, and waits until the browser has drawn it live (the server's snapshot is
 * gone), the theme is on `<html>` and the fonts have loaded. Returns the example's preview.
 */
export async function openExample(page: Page, example: ShowcaseExample, theme: ThemeName): Promise<Locator> {
  await page.clock.setFixedTime(FIXED_NOW);
  // The theme provider reads the stored choice before React loads, as it does for a reader who picked one.
  await page.addInitScript(
    ({ key, value }: { readonly key: string; readonly value: string }): void => window.localStorage.setItem(key, value),
    { key: THEME_STORAGE_KEY, value: theme },
  );
  await page.emulateMedia({ colorScheme: DARK_THEMES.has(theme) ? "dark" : "light", reducedMotion: "reduce" });
  await page.goto(examplePath(example));

  await expect(page.locator("html")).toHaveClass(new RegExp(`(^|\\s)${theme}(\\s|$)`));
  const preview = page.locator(previewSelector(example));
  await expect(preview).toBeVisible();
  await expect(preview.locator('[data-slot="preview-snapshot"]')).toHaveCount(0);
  await page.evaluate(async (): Promise<void> => {
    await document.fonts.ready;
  });
  return preview;
}

/** Picks `density` in the example's own density menu, as a reader would. */
export async function setDensity(page: Page, preview: Locator, density: GridDensity): Promise<void> {
  // With the keyboard, as a reader may: the examples above go live as the page settles and move this one, so a click
  // at the trigger's place could land beside it. The table has its rows first.
  await expect(preview.locator('[data-slot="data-table-root"]:not([aria-busy])')).toHaveCount(1);
  await preview.getByRole("button", { name: DENSITY_MENU.trigger, exact: true }).press("Enter");
  await expect(page.getByRole("menu")).toHaveCount(1);
  await page.getByRole("menuitemradio", { name: DENSITY_MENU.names[density], exact: true }).press("Enter");
  // The item closes the menu as it picks, and the table marks its root with the density it now has.
  await expect(page.getByRole("menu")).toHaveCount(0);
  await expect(preview.locator(`[data-slot="data-table-root"][data-density="${density}"]`)).toHaveCount(1);
}

/** Leaves nothing hovered or focused, so that no hover colour or focus ring reaches a screenshot. */
async function settle(page: Page): Promise<void> {
  await page.mouse.move(0, 0);
  await page.evaluate((): void => {
    const active = document.activeElement;
    if (active instanceof HTMLElement) active.blur();
  });
}

/**
 * Compares `shot` with its baseline: the example's preview, or the viewport for a screen whose target is the page,
 * with the screen's unstable regions painted over. The config disables animations and hides the caret.
 */
export async function expectScreen(page: Page, preview: Locator, shot: ReferenceShot): Promise<void> {
  await settle(page);
  const mask = (shot.screen.masks ?? []).map((selector): Locator => page.locator(selector));
  if (shot.screen.target === "page") {
    await expect(page).toHaveScreenshot(shot.fileName, { mask });
    return;
  }
  await expect(preview).toHaveScreenshot(shot.fileName, { mask });
}

/** The serious and critical WCAG 2.2 A and AA problems axe finds inside `selector` (an empty list means none). */
export async function accessibilityViolations(page: Page, selector: string): Promise<readonly AccessibilityViolation[]> {
  await page.addScriptTag({ path: AXE_SCRIPT });
  const found = await page.evaluate(
    async ({ context, tags }: { readonly context: string; readonly tags: readonly string[] }): Promise<readonly object[]> => {
      const runner = window.axe;
      if (runner === undefined) throw new Error("axe-core was not injected into the page.");
      const results = await runner.run(context, { runOnly: { type: "tag", values: tags }, resultTypes: ["violations"] });
      return results.violations;
    },
    { context: selector, tags: WCAG_TAGS },
  );

  return AxeViolationsSchema.parse(found).flatMap((violation): AccessibilityViolation[] => {
    const impact = violation.impact ?? "";
    if (!FAILING_IMPACTS.has(impact)) return [];
    return [
      {
        rule: violation.id,
        impact,
        help: violation.help,
        targets: violation.nodes.flatMap((node): string[] => node.target.map(String)),
        html: violation.nodes.map((node): string => node.html),
      },
    ];
  });
}
