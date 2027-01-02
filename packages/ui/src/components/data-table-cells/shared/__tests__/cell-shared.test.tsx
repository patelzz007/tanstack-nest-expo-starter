import { NO_CONDITIONAL_STYLE, type TrendDirection } from "@repo/ui-kit-logic";
import type { CheckAnswer, HeatLevel, RankMedal } from "@repo/ui/components/data-table-cells/shared/cell-labels";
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
const CHECK_ANSWERS: readonly CheckAnswer[] = ["yes", "no", "notApplicable"];
const RANK_MEDALS: readonly RankMedal[] = ["gold", "silver", "bronze"];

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

  it("default to the English pack for the check, rank, chips, strip and chart variants", () => {
    const english = UI_KIT_LABELS_EN.dataTableCells;
    const own = DEFAULT_DATA_TABLE_CELL_LABELS;
    expect(own.listSeparator).toBe(english.listSeparator);
    expect(own.labelledValue("Headhaul", "120")).toBe(english.labelledValue("Headhaul", "120"));
    for (const answer of CHECK_ANSWERS) {
      expect(own.check(answer)).toBe(english.check(answer));
    }
    expect(own.rank("3")).toBe(english.rank("3"));
    for (const medal of RANK_MEDALS) {
      expect(own.rankMedal(medal)).toBe(english.rankMedal(medal));
    }
    for (const direction of DIRECTIONS) {
      for (const places of [1, 2]) {
        expect(own.rankMovement(direction, places)).toBe(english.rankMovement(direction, places));
      }
    }
    expect(own.moreItems(3, "A, B, C")).toBe(english.moreItems(3, "A, B, C"));
    for (const count of [1, 12]) {
      expect(own.strip(count, "Open 3")).toBe(english.strip(count, "Open 3"));
      expect(own.stripSwarm(count, "45", "98", "0", "100")).toBe(english.stripSwarm(count, "45", "98", "0", "100"));
      expect(own.dotMatrix(count, "3", "18", "15")).toBe(english.dotMatrix(count, "3", "18", "15"));
    }
    expect(own.stripSpan("3 Feb", "30 Jun")).toBe(english.stripSpan("3 Feb", "30 Jun"));
    expect(own.ofTarget("72%", "80%")).toBe(english.ofTarget("72%", "80%"));
    expect(own.stacked("100", "Email 40, Chat 60")).toBe(english.stacked("100", "Email 40, Chat 60"));
    expect(own.rangeBand("12", "18", "15")).toBe(english.rangeBand("12", "18", "15"));
  });

  it("word the new renderers in English", () => {
    const own = DEFAULT_DATA_TABLE_CELL_LABELS;
    expect([own.check("yes"), own.check("no"), own.check("notApplicable")]).toEqual(["Yes", "No", "Not applicable"]);
    expect(own.rank("3")).toBe("Rank 3");
    expect(RANK_MEDALS.map((medal) => own.rankMedal(medal))).toEqual(["gold medal", "silver medal", "bronze medal"]);
    expect(own.rankMovement("up", 1)).toBe("up 1 place");
    expect(own.rankMovement("down", 2)).toBe("down 2 places");
    expect(own.rankMovement("flat", 0)).toBe("no change");
    expect(own.moreItems(2, "B, C")).toBe("2 more: B, C");
    expect(own.strip(1, "Open")).toBe("1 item: Open");
    expect(own.strip(12, "Open 3, None 9")).toBe("12 items: Open 3, None 9");
    expect(own.stripSwarm(1, "45", "45", "0", "100")).toBe("1 mark from 45 to 45, on a scale of 0 to 100");
    expect(own.stripSwarm(8, "45", "98", "0", "100")).toBe("8 marks from 45 to 98, on a scale of 0 to 100");
    expect(own.stripSpan("3 Feb 2027", "30 Jun 2027")).toBe("From 3 Feb 2027 to 30 Jun 2027");
    expect(own.ofTarget("72%", "80%")).toBe("72% of target 80%");
    expect(own.stacked("100", "Email 40, Chat 60")).toBe("Total 100: Email 40, Chat 60");
    expect(own.rangeBand("12", "18", "15")).toBe("Range 12 to 18, latest 15");
    expect(own.dotMatrix(1, "3", "3", "3")).toBe("1 value from 3 to 3, latest 3");
    expect(own.dotMatrix(12, "3", "18", "15")).toBe("12 values from 3 to 18, latest 15");
    expect(own.labelledValue("Headhaul", "120")).toBe("Headhaul 120");
  });

  it("read in every language", () => {
    expect(UI_KIT_LANGUAGE_PACKS.ms.dataTableCells.sparkline("up", "12", "18")).toBe("Arah aliran: meningkat, dari 12 ke 18");
    expect(UI_KIT_LANGUAGE_PACKS["zh-Hans"].dataTableCells.trend("down", "-3%")).toBe("下降，-3%");
    expect(UI_KIT_LANGUAGE_PACKS.ta.dataTableCells.heatmap("82%", "high")).toBe("82%, அதிகம்");
    expect(UI_KIT_LANGUAGE_PACKS.ms.dataTableCells.check("notApplicable")).toBe("Tidak berkenaan");
    expect(UI_KIT_LANGUAGE_PACKS["zh-Hans"].dataTableCells.rank("3")).toBe("第 3 名");
    expect(UI_KIT_LANGUAGE_PACKS["zh-Hans"].dataTableCells.rankMovement("up", 2)).toBe("上升 2 位");
    expect(UI_KIT_LANGUAGE_PACKS.ta.dataTableCells.rankMedal("gold")).toBe("தங்கப் பதக்கம்");
    expect(UI_KIT_LANGUAGE_PACKS.ms.dataTableCells.ofTarget("72%", "80%")).toBe("72% daripada sasaran 80%");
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
    expect(toneClass("success", "soft")).toBe(
      "bg-success-soft text-success-foreground forced-colors:outline-1 forced-colors:-outline-offset-1 forced-colors:outline-[color:CanvasText]",
    );
    expect(toneClass("info", "solid")).toBe(
      "bg-info-foreground text-background forced-colors:bg-[CanvasText] forced-colors:text-[Canvas]",
    );
    expect(toneClass("muted", "text")).toBe("text-muted-foreground");
  });

  it("turn a resolved conditional style into classes", () => {
    expect(resolvedStyleClass(NO_CONDITIONAL_STYLE)).toBe("");
    expect(resolvedStyleClass({ tone: "warning", surface: "soft", weight: "strong", ruleIds: ["r"] })).toBe(
      "bg-warning-soft text-warning-foreground forced-colors:outline-1 forced-colors:-outline-offset-1 forced-colors:outline-[color:CanvasText] font-semibold",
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
