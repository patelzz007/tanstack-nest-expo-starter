import type { CellTone } from "@repo/ui-kit-logic";
import {
  HEAT_LEVELS,
  heatLevelClass,
  heatLevelOf,
  readHeatCuts,
} from "@repo/ui/components/data-table-cells/heatmap/heatmap-geometry";

const TONES: readonly CellTone[] = ["success", "warning", "danger", "info", "neutral", "muted"];

describe("readHeatCuts", () => {
  it("splits min…max into five even bands", () => {
    expect(readHeatCuts(0, 100, undefined)).toEqual([20, 40, 60, 80]);
    expect(readHeatCuts(-50, 50, undefined)).toEqual([-30, -10, 10, 30]);
  });

  it("refuses a range it cannot split", () => {
    expect(readHeatCuts(5, 5, undefined)).toBeNull();
    expect(readHeatCuts(10, 0, undefined)).toBeNull();
    expect(readHeatCuts(Number.NaN, 10, undefined)).toBeNull();
  });

  it("takes four ascending cut points instead, when given", () => {
    expect(readHeatCuts(0, 100, [10, 50, 90, 99])).toEqual([10, 50, 90, 99]);
    expect(readHeatCuts(Number.NaN, Number.NaN, [1, 2, 3, 4])).toEqual([1, 2, 3, 4]);
  });

  it("refuses cut points that are too few, too many, out of order or not finite", () => {
    expect(readHeatCuts(0, 100, [10, 50, 90])).toBeNull();
    expect(readHeatCuts(0, 100, [10, 20, 30, 40, 50])).toBeNull();
    expect(readHeatCuts(0, 100, [10, 50, 50, 90])).toBeNull();
    expect(readHeatCuts(0, 100, [40, 30, 20, 10])).toBeNull();
    expect(readHeatCuts(0, 100, [10, Number.NaN, 50, 90])).toBeNull();
  });
});

describe("heatLevelOf", () => {
  it("puts a value in the band it reaches; a cut point starts the next band", () => {
    const cuts = readHeatCuts(0, 100, undefined);
    expect(cuts).not.toBeNull();
    if (cuts === null) {
      return;
    }
    expect(heatLevelOf(-10, cuts)).toBe("veryLow");
    expect(heatLevelOf(19.9, cuts)).toBe("veryLow");
    expect(heatLevelOf(20, cuts)).toBe("low");
    expect(heatLevelOf(45, cuts)).toBe("medium");
    expect(heatLevelOf(60, cuts)).toBe("high");
    expect(heatLevelOf(80, cuts)).toBe("veryHigh");
    expect(heatLevelOf(1000, cuts)).toBe("veryHigh");
  });
});

describe("heatLevelClass", () => {
  it("tints every tone more strongly at each level, with readable text", () => {
    for (const tone of TONES) {
      const classes = HEAT_LEVELS.map((level) => heatLevelClass(tone, level));
      expect(new Set(classes).size).toBe(HEAT_LEVELS.length);
      for (const [index, value] of classes.entries()) {
        expect(value).toContain(index < 3 ? "text-foreground" : "text-background");
      }
    }
    expect(heatLevelClass("info", "veryLow")).toBe("bg-info-foreground/8 text-foreground");
    expect(heatLevelClass("info", "medium")).toBe("bg-info-foreground/22 text-foreground");
    expect(heatLevelClass("info", "high")).toBe(
      "bg-info-foreground/90 text-background forced-colors:bg-[CanvasText] forced-colors:text-[Canvas]",
    );
    expect(heatLevelClass("muted", "high")).toBe(
      "bg-muted-foreground/95 text-background forced-colors:bg-[CanvasText] forced-colors:text-[Canvas]",
    );
    expect(heatLevelClass("danger", "veryHigh")).toBe(
      "bg-destructive-foreground text-background forced-colors:bg-[CanvasText] forced-colors:text-[Canvas]",
    );
  });
});
