import { NO_CONDITIONAL_STYLE, type TrendDirection } from "@repo/ui-kit-logic";
import type { HeatLevel } from "@repo/ui/components/data-table-cells/shared/cell-labels";
import { DEFAULT_DATA_TABLE_CELL_LABELS } from "@repo/ui/components/data-table-cells/shared/cell-labels";
import { CellPlaceholder } from "@repo/ui/components/data-table-cells/shared/cell-placeholder";
import { resolvedStyleClass, toneClass } from "@repo/ui/components/data-table-cells/shared/cell-style";
import { DATA_TABLE_CELL_DENSITIES } from "@repo/ui/components/data-table-cells/shared/cell-types";
import { RELATIVE_CELL_REFRESH_MS, useCellClock } from "@repo/ui/components/data-table-cells/shared/use-cell-clock";
import { UiKitLabelsProvider } from "@repo/ui/components/ui-kit-labels-provider";
import { UI_KIT_LANGUAGE_PACKS } from "@repo/ui/lib/labels/all-language-packs";
import { UI_KIT_LABELS_EN } from "@repo/ui/lib/labels/en";
import { act, cleanup, render, screen } from "@testing-library/react";
import * as React from "react";
import { renderToString } from "react-dom/server";

import { accessibilityViolations } from "../../../../../test/axe";

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const DIRECTIONS: readonly TrendDirection[] = ["up", "down", "flat"];
const HEAT_LEVELS: readonly HeatLevel[] = ["veryLow", "low", "medium", "high", "veryHigh"];

describe("the cell labels", () => {
  it("default to the English pack, word for word", () => {
    const english = UI_KIT_LABELS_EN.dataTableCells;
    const own = DEFAULT_DATA_TABLE_CELL_LABELS;
    expect(own.empty).toBe(english.empty);
    expect(own.invalid).toBe(english.invalid);
    expect(own.moreActions).toBe(english.moreActions);
    expect(own.copied).toBe(english.copied);
    expect(own.opensInNewTab).toBe(english.opensInNewTab);
    expect(own.sparklineEmpty).toBe(english.sparklineEmpty);
    expect(own.copy("INV-1")).toBe(english.copy("INV-1"));
    for (const direction of DIRECTIONS) {
      expect(own.trend(direction, "+5%")).toBe(english.trend(direction, "+5%"));
      expect(own.sparkline(direction, "12", "18")).toBe(english.sparkline(direction, "12", "18"));
    }
    expect(own.bar("950", "1,000")).toBe(english.bar("950", "1,000"));
    expect(own.progressWithTarget("75", "100", "90")).toBe(english.progressWithTarget("75", "100", "90"));
    for (const level of HEAT_LEVELS) {
      expect(own.heatmap("82%", level)).toBe(english.heatmap("82%", level));
    }
  });

  it("read in every language", () => {
    expect(UI_KIT_LANGUAGE_PACKS.ms.dataTableCells.sparkline("up", "12", "18")).toBe("Arah aliran: meningkat, dari 12 ke 18");
    expect(UI_KIT_LANGUAGE_PACKS["zh-Hans"].dataTableCells.trend("down", "-3%")).toBe("下降，-3%");
    expect(UI_KIT_LANGUAGE_PACKS.ta.dataTableCells.heatmap("82%", "high")).toBe("82%, அதிகம்");
  });
});

describe("CellPlaceholder", () => {
  it("shows a dash and names an empty or invalid value", async () => {
    const { container } = render(
      <div>
        <CellPlaceholder reason="empty" />
        <CellPlaceholder reason="invalid" className="ms-1" />
      </div>,
    );
    expect(screen.getByText("No value").className).toBe("sr-only");
    expect(screen.getByText("Invalid value")).toBeDefined();
    expect(container.querySelectorAll('[aria-hidden="true"]')).toHaveLength(2);
    expect(await accessibilityViolations(container)).toEqual([]);
  });

  it("reads the provider's language", () => {
    render(
      <UiKitLabelsProvider labels={UI_KIT_LANGUAGE_PACKS.ms}>
        <CellPlaceholder reason="empty" />
      </UiKitLabelsProvider>,
    );
    expect(screen.getByText("Tiada nilai")).toBeDefined();
  });
});

describe("the cell styles", () => {
  it("map every tone to semantic tokens on each surface", () => {
    expect(toneClass("danger")).toBe("text-destructive-foreground");
    expect(toneClass("success", "soft")).toBe("bg-success-soft text-success-foreground");
    expect(toneClass("info", "solid")).toBe("bg-info-foreground text-background");
    expect(toneClass("muted", "text")).toBe("text-muted-foreground");
  });

  it("turn a resolved conditional style into classes", () => {
    expect(resolvedStyleClass(NO_CONDITIONAL_STYLE)).toBe("");
    expect(resolvedStyleClass({ tone: "warning", surface: "soft", weight: "strong", ruleIds: ["r"] })).toBe(
      "bg-warning-soft text-warning-foreground font-semibold",
    );
    expect(resolvedStyleClass({ tone: null, surface: null, weight: "regular", ruleIds: ["r"] })).toBe("font-normal");
  });

  it("list the three densities", () => {
    expect(DATA_TABLE_CELL_DENSITIES).toEqual(["compact", "default", "spacious"]);
  });
});

/** Shows the shared clock's reading. */
function ClockProbe(): React.JSX.Element {
  const now = useCellClock();
  return <span>{now === null ? "none" : String(now)}</span>;
}

describe("useCellClock", () => {
  it("has no clock during a server render", () => {
    expect(renderToString(<ClockProbe />)).toContain("none");
  });

  it("ticks one shared clock while cells are mounted, and starts again after the last leaves", () => {
    vi.useFakeTimers({ toFake: ["Date", "setInterval", "clearInterval"] });
    vi.setSystemTime(1000);
    const { unmount } = render(
      <>
        <ClockProbe />
        <ClockProbe />
      </>,
    );
    expect(screen.getAllByText("1000")).toHaveLength(2);
    act(() => {
      vi.setSystemTime(5000);
      vi.advanceTimersByTime(RELATIVE_CELL_REFRESH_MS);
    });
    expect(screen.getAllByText(String(5000 + RELATIVE_CELL_REFRESH_MS))).toHaveLength(2);
    unmount();
    vi.setSystemTime(9000);
    render(<ClockProbe />);
    expect(screen.getByText("9000")).toBeDefined();
  });
});
