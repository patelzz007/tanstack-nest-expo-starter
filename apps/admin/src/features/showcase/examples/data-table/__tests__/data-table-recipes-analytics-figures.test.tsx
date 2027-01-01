// @vitest-environment jsdom
// The analytics recipes on the new DataTable, part one: the heatmap, cohort retention, conditional formatting, the
// production dashboard and the KPIs. Each draws its sample through the kit's cell renderers, does what its features
// turn on, passes an axe scan and logs nothing. Each reads its rows from the API's dataset (#51), so the tests answer
// from the rows the API stores, and a sort is the API's.
import { CohortRowSchema, LineShiftRowSchema, StockItemRowSchema, WeeklyKpiRowSchema } from "@repo/contracts/showcase";
import { cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import type * as React from "react";
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from "vite-plus/test";

import {
  DataTableRecipeCohortRetention,
  retentionShare,
} from "@/features/showcase/examples/data-table/data-table-recipe-cohort-retention";
import {
  DataTableRecipeConditionalFormatting,
  meetsStockRule,
  STOCK_RULES,
  stockLevelOf,
} from "@/features/showcase/examples/data-table/data-table-recipe-conditional-formatting";
import { DataTableRecipeHeatmap } from "@/features/showcase/examples/data-table/data-table-recipe-heatmap";
import {
  DataTableRecipeKpi,
  formatKpi,
  lastTwo,
  moveTone,
  weeklyChange,
} from "@/features/showcase/examples/data-table/data-table-recipe-kpi";
import {
  DataTableRecipeProductionDashboard,
  progressShare,
  shiftChange,
} from "@/features/showcase/examples/data-table/data-table-recipe-production-dashboard";

import { accessibilityViolations } from "../../../../../../../../packages/ui/test/axe";
import { installJsdomUiShims } from "../../../../../../test/showcase/jsdom-ui-shims";
import { lastQuery, storedRows } from "../../../../../../test/showcase/stored-showcase-data";
import { examplesApi, renderWithRows } from "./data-table-examples-api";

installJsdomUiShims();

/** The rows the API stores for the recipes. */
const COHORTS = storedRows("cohort-retention", CohortRowSchema);
const STOCK = storedRows("stock-levels", StockItemRowSchema);
const KPIS = storedRows("weekly-kpis", WeeklyKpiRowSchema);
const LINE_SHIFTS = storedRows("line-shifts", LineShiftRowSchema);
const HOURS = ["08:00", "09:00", "10:00", "11:00", "12:00", "13:00", "14:00", "15:00", "16:00", "17:00"];

let consoleError: MockInstance<typeof console.error>;

beforeEach((): void => {
  consoleError = vi.spyOn(console, "error").mockImplementation((): void => undefined);
});

afterEach((): void => {
  cleanup();
  expect(consoleError).not.toHaveBeenCalled();
  consoleError.mockRestore();
});

/** A drawn row's cells as a conditional-formatting predicate reads them. */
function cells(item: Readonly<Record<string, number>>): (columnId: string) => number | undefined {
  const byColumn = new Map(Object.entries(item));
  return (columnId: string): number | undefined => byColumn.get(columnId);
}

/** The body row of the record `id`. */
function rowOf(id: string): HTMLElement {
  const row = document.querySelector<HTMLElement>(`tr[data-row-id="${id}"]`);
  if (row === null) throw new Error(`no row ${id}`);
  return row;
}

/** The cell of the record `id` in the column `columnId`. */
function cellOf(id: string, columnId: string): HTMLElement {
  const cell = rowOf(id).querySelector<HTMLElement>(`td[data-column-id="${columnId}"]`);
  if (cell === null) throw new Error(`no cell ${id} / ${columnId}`);
  return cell;
}

/** The cell of the record `id` at `index` from the start: the analytics view does not mark its cells with a column id. */
function cellAt(id: string, index: number): HTMLElement {
  const cell = rowOf(id).querySelectorAll<HTMLElement>("td").item(index);
  if (cell === null) throw new Error(`no cell ${id} / ${String(index)}`);
  return cell;
}

/** The record ids of the body rows, in the order shown. */
function rowIds(): readonly string[] {
  return [...document.querySelectorAll("tbody tr[data-row-id]")].map((row): string => row.getAttribute("data-row-id") ?? "");
}

const RECIPES: readonly (readonly [string, () => React.JSX.Element])[] = [
  ["heatmap", DataTableRecipeHeatmap],
  ["cohort retention", DataTableRecipeCohortRetention],
  ["conditional formatting", DataTableRecipeConditionalFormatting],
  ["production dashboard", DataTableRecipeProductionDashboard],
  ["KPIs", DataTableRecipeKpi],
];

describe("the analytics recipes, part one", () => {
  it.each(RECIPES)("the %s recipe has no serious accessibility problem", async (_name, Recipe): Promise<void> => {
    const { container } = await renderWithRows(<Recipe />);

    expect(await accessibilityViolations(container)).toEqual([]);
  });
});

describe("DataTableRecipeHeatmap", () => {
  it("draws every hour and tints each day's figure on one scale the API keeps for the whole grid", async (): Promise<void> => {
    const api = examplesApi();
    await renderWithRows(<DataTableRecipeHeatmap />, api.Providers);

    expect(rowIds()).toEqual(HOURS);
    expect(api.asked.at(0)?.query.pagination).toEqual({ kind: "offset", pageIndex: 0, pageSize: 10 });
    const lunch = cellOf("12:00", "Mon").querySelector('[data-slot="cell-heatmap"]');
    const opening = cellOf("08:00", "Sun").querySelector('[data-slot="cell-heatmap"]');
    expect(lunch?.getAttribute("data-level")).toBe("veryHigh");
    expect(opening?.getAttribute("data-level")).toBe("veryLow");
    expect(screen.getByRole("region", { name: "Orders by hour" })).toBeTruthy();
  });
});

describe("DataTableRecipeCohortRetention", () => {
  it("draws each month's share on the heat scale, and a dash for a month not reached", async (): Promise<void> => {
    await renderWithRows(<DataTableRecipeCohortRetention />);

    expect(cellOf("Jun", "month-1").textContent).toContain("62%");
    expect(within(cellOf("Nov", "month-2")).getByText("No value")).toBeTruthy();
    expect(cellOf("Jun", "signups").textContent).toBe("400");
  });

  it("works a share out for every period reached, and none after", () => {
    const [first] = COHORTS;
    const last = COHORTS.at(-1);
    if (first === undefined || last === undefined) throw new Error("the sample has cohorts");

    expect(retentionShare(first, 0)).toBeCloseTo(0.62, 2);
    expect(retentionShare(last, 1)).toBeNull();
  });
});

describe("DataTableRecipeConditionalFormatting", () => {
  it("styles each on-hand figure by the first rule it meets, and names the level in a pill", async (): Promise<void> => {
    await renderWithRows(<DataTableRecipeConditionalFormatting />);

    const onHand = 1;
    const level = 4;
    expect(cellAt("STP-26", onHand).className).toMatch(/bg-destructive-soft.*font-semibold/u);
    expect(cellAt("INK-BLK", onHand).className).toMatch(/text-warning-foreground.*font-semibold/u);
    expect(cellAt("PEN-BLU", onHand).className).toContain("text-info-foreground");
    expect(cellAt("PAP-A4", onHand).className).not.toMatch(/foreground|soft/u);
    expect(cellAt("STP-26", level).textContent).toBe("Out of stock");
    expect(cellAt("ENV-C5", level).textContent).toBe("Healthy");
  });

  it("decides each level by the first matching rule, and a line it does not know meets none", () => {
    expect(STOCK.map(stockLevelOf)).toEqual(["healthy", "reorder", "out", "low", "healthy", "low"]);
    expect(STOCK_RULES.map((rule) => rule.level)).toEqual(["out", "reorder", "low"]);
    const [out] = STOCK_RULES;
    if (out === undefined) throw new Error("the recipe has rules");
    expect(meetsStockRule(out, cells({ onHand: 0, reorderPoint: 40, daysOfCover: 0 }))).toBe(true);
    expect(meetsStockRule(out, cells({ onHand: 18, reorderPoint: 25, daysOfCover: 6 }))).toBe(false);
  });
});

describe("DataTableRecipeProductionDashboard", () => {
  it("draws output against each line's own target, the move since last shift and the yield", async (): Promise<void> => {
    await renderWithRows(<DataTableRecipeProductionDashboard />);

    expect(screen.getByRole("img", { name: /1,134 of 1,200/u })).toBeTruthy();
    expect(cellOf("Line 2", "produced").innerHTML).toContain("warning");
    expect(cellOf("Line 1", "produced").innerHTML).not.toContain("warning");
    expect(cellOf("Line 1", "trend").textContent).toContain("+8%");
    // Line 5 was commissioned this shift: it has nothing to compare against.
    expect(within(cellOf("Line 5", "trend")).getByText("No value")).toBeTruthy();
    expect(cellOf("Line 4", "yield").textContent).toBe("91.8%");
  });

  it("sorts by a header on the API", async (): Promise<void> => {
    const api = examplesApi();
    await renderWithRows(<DataTableRecipeProductionDashboard />, api.Providers);

    fireEvent.click(screen.getByRole("button", { name: /Yield/u }));

    // A figure sorts the largest first.
    await waitFor((): void => {
      expect(rowIds()).toEqual(["Line 1", "Line 3", "Line 2", "Line 4", "Line 5"]);
    });
    expect(lastQuery(api.asked)?.sorting).toEqual([{ field: "yield", direction: "desc", nulls: "last" }]);
  });

  it("works progress out capped at done, and the change from the last shift", () => {
    expect(LINE_SHIFTS.map((shift) => Number(progressShare(shift).toFixed(3)))).toEqual([0.945, 0.683, 1, 0.517, 0.45]);
    const [first] = LINE_SHIFTS;
    if (first === undefined) throw new Error("the sample has lines");
    expect(progressShare({ ...first, target: 0 })).toBe(0);
    expect(shiftChange(first)).toBeCloseTo(8, 0);
  });
});

describe("DataTableRecipeKpi", () => {
  it("draws this week, the change coloured by whether it is good news, and the last eight weeks", async (): Promise<void> => {
    await renderWithRows(<DataTableRecipeKpi />);

    expect(cellOf("revenue", "current").textContent).toContain("53,400");
    // A rise in support tickets is bad news, so its change takes the danger tone.
    expect(cellOf("tickets", "change").querySelector('[data-slot="cell-trend"]')?.className).toMatch(/destructive/u);
    expect(cellOf("churn", "change").querySelector('[data-slot="cell-trend"]')?.className).toMatch(/success/u);
    expect(within(cellOf("trials", "change")).getByText("No value")).toBeTruthy();
    expect(within(rowOf("revenue")).getByRole("img", { name: /rising/iu })).toBeTruthy();
  });

  it("reads the last two weeks and whether the move is good news for that metric", () => {
    const [revenue, , churn, tickets] = KPIS;
    if (revenue === undefined || churn === undefined || tickets === undefined) throw new Error("four metrics");

    expect(lastTwo(revenue)).toEqual({ previous: 51200, current: 53400 });
    expect(moveTone(revenue)).toBe("good");
    expect(moveTone(churn)).toBe("good");
    expect(moveTone(tickets)).toBe("bad");
    expect(moveTone({ ...revenue, weeks: [5, 5] })).toBe("neutral");
    expect(lastTwo({ ...revenue, weeks: [] })).toEqual({ previous: 0, current: 0 });
    expect(weeklyChange({ ...revenue, weeks: [0, 3] })).toBeNull();
    expect(formatKpi(revenue, 1)).toMatch(/^RM\s?1$/u);
    expect([churn, tickets].map((kpi) => formatKpi(kpi, 0.5))).toEqual(["50%", "0.5"]);
  });
});
