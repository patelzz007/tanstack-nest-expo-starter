import { DEFAULT_DENSITY_LABELS } from "@repo/ui/components/data-table";
import { describe, expect, it } from "vite-plus/test";

import {
  accessibilityScans,
  DENSITY_MENU,
  examplePath,
  REFERENCE_SCREENS,
  referenceShots,
  type ReferenceScreen,
  VIEWPORT_ORDER,
  VIEWPORTS,
} from "../../visual/screens";

const OVERVIEW: ReferenceScreen = {
  name: "table-overview",
  kinds: ["light-theme", "dark-theme"],
  example: { family: "data-table", part: "basics", anchor: "overview" },
  themes: ["light", "dark"],
  viewports: ["desktop-wide", "mobile"],
};

describe("referenceShots", () => {
  it("takes a screen in every theme at every viewport, named after all three", () => {
    expect(referenceShots([OVERVIEW]).map((shot) => [shot.theme, shot.viewport, shot.density, shot.fileName])).toEqual([
      ["light", "desktop-wide", undefined, "table-overview-light-desktop-wide.png"],
      ["light", "mobile", undefined, "table-overview-light-mobile.png"],
      ["dark", "desktop-wide", undefined, "table-overview-dark-desktop-wide.png"],
      ["dark", "mobile", undefined, "table-overview-dark-mobile.png"],
    ]);
  });

  it("takes one shot per density when the screen lists densities, and names the density", () => {
    const shots = referenceShots([
      { ...OVERVIEW, themes: ["light"], viewports: ["desktop-wide"], densities: ["compact", "spacious"] },
    ]);

    expect(shots.map((shot) => shot.fileName)).toEqual([
      "table-overview-light-desktop-wide-compact.png",
      "table-overview-light-desktop-wide-spacious.png",
    ]);
    expect(shots.map((shot) => shot.density)).toEqual(["compact", "spacious"]);
  });

  it("keeps the screen on each shot, for its example and masks", () => {
    expect(referenceShots([OVERVIEW]).every((shot) => shot.screen === OVERVIEW)).toBe(true);
  });

  it("throws for two shots of one name, which would overwrite each other's baseline", () => {
    expect(() => referenceShots([OVERVIEW, { ...OVERVIEW, themes: ["dark"] }])).toThrow(
      "Two reference shots are named table-overview-dark-desktop-wide.png.",
    );
  });

  it("throws for a screen not named in kebab case", () => {
    expect(() => referenceShots([{ ...OVERVIEW, name: "Table overview" }])).toThrow(
      'The reference screen "Table overview" is not named in kebab case.',
    );
  });
});

describe("accessibilityScans", () => {
  it("scans each screen once per theme, at its first viewport", () => {
    expect(accessibilityScans([OVERVIEW]).map((scan) => [scan.title, scan.theme, scan.viewport])).toEqual([
      ["table-overview in light", "light", "desktop-wide"],
      ["table-overview in dark", "dark", "desktop-wide"],
    ]);
  });

  it("scans nothing of a screen with no viewport", () => {
    expect(accessibilityScans([{ ...OVERVIEW, viewports: [] }])).toEqual([]);
  });
});

describe("DENSITY_MENU", () => {
  it("is the DataTable density menu's default English copy", () => {
    expect(DENSITY_MENU).toEqual({ trigger: DEFAULT_DENSITY_LABELS.trigger, names: DEFAULT_DENSITY_LABELS.names });
  });
});

describe("examplePath", () => {
  it("opens the example's part of the showcase, scrolled to its anchor", () => {
    expect(examplePath(OVERVIEW.example)).toBe("/components/data-table/basics#overview");
  });
});

describe("the reference screens", () => {
  it("name every shot apart, in kebab case", () => {
    expect(referenceShots(REFERENCE_SCREENS).length).toBeGreaterThan(0);
  });

  it("each stand for at least one kind of spec §11.7, in at least one theme", () => {
    expect(REFERENCE_SCREENS.filter((screen) => screen.kinds.length === 0 || screen.themes.length === 0)).toEqual([]);
  });

  it("run at every viewport of the fixed list, and the list runs from widest to narrowest", () => {
    expect(VIEWPORT_ORDER).toEqual(["desktop-wide", "desktop-narrow", "mobile"]);
    expect(VIEWPORT_ORDER.map((viewport) => VIEWPORTS[viewport].width)).toEqual([1440, 1024, 390]);
    expect(VIEWPORT_ORDER.map((viewport) => VIEWPORTS[viewport].mobile)).toEqual([false, false, true]);
  });
});
