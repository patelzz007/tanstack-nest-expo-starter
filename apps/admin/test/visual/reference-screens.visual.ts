// The reference screens of spec §11.7, from screens.ts: a screenshot of each against its committed baseline, and an axe
// scan of each screen in each theme. A failure attaches the expected, actual and diff images to the HTML report.

import { expect, test } from "@playwright/test";

import { accessibilityViolations, expectScreen, openExample, previewSelector, setDensity } from "./harness";
import {
  accessibilityScans,
  REFERENCE_SCREENS,
  referenceShots,
  type ReferenceShot,
  VIEWPORT_ORDER,
  type VisualViewport,
  VIEWPORTS,
} from "./screens";

const SHOTS = referenceShots(REFERENCE_SCREENS);
const SCANS = accessibilityScans(REFERENCE_SCREENS);

/** The browser options of one viewport: its size, and touch and the mobile meta viewport for a phone. */
function viewportOptions(viewport: VisualViewport): {
  readonly viewport: { readonly width: number; readonly height: number };
  readonly isMobile: boolean;
  readonly hasTouch: boolean;
} {
  const { width, height, mobile } = VIEWPORTS[viewport];
  return { viewport: { width, height }, isMobile: mobile, hasTouch: mobile };
}

for (const viewport of VIEWPORT_ORDER) {
  const shots = SHOTS.filter((shot: ReferenceShot): boolean => shot.viewport === viewport);
  const scans = SCANS.filter((scan): boolean => scan.viewport === viewport);
  if (shots.length + scans.length === 0) continue;

  test.describe(viewport, (): void => {
    test.use(viewportOptions(viewport));

    for (const shot of shots) {
      test(`looks as its baseline: ${shot.fileName}`, async ({ page }): Promise<void> => {
        const preview = await openExample(page, shot.screen.example, shot.theme);
        if (shot.density !== undefined) await setDensity(page, preview, shot.density);
        await expectScreen(page, preview, shot);
      });
    }

    for (const scan of scans) {
      test(`has no serious WCAG 2.2 AA problem: ${scan.title}`, async ({ page }): Promise<void> => {
        await openExample(page, scan.screen.example, scan.theme);
        expect(await accessibilityViolations(page, previewSelector(scan.screen.example))).toEqual([]);
      });
    }
  });
}
