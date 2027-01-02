// @vitest-environment jsdom
// Scenario 15, Retail P&L Outlook, used: the stated full-year and variance checks hold in the rendered sheet, a
// forecast pasted into October to December recalculates the full year and net revenue, undo puts it back, an actual
// month and a bad confidence are refused, a variance past the tolerance is tinted, and axe finds nothing serious.
import { RETAIL_PNL_FORECAST_MONTHS, RetailPnlLineSchema } from "@repo/contracts/showcase";
import { cleanup, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

import {
  checkOutlookInput,
  inputLinesOf,
  isOutlookInput,
  SpreadsheetScenario15Example,
} from "@/features/showcase/examples/spreadsheet/spreadsheet-scenario-15";
import { numberOf, sheetRecords } from "@/features/showcase/examples/spreadsheet/spreadsheet-scenario-parts";

import { accessibilityViolations } from "../../../../../../../../packages/ui/test/axe";
import { installJsdomUiShims } from "../../../../../../test/showcase/jsdom-ui-shims";
import { storedRows } from "../../data-table/__tests__/data-table-scenario-api";
import {
  cellAt,
  checksOf,
  renderScenario,
  sheetStatus,
  shownAt,
  storedWorkbook,
  useSheetViewport,
} from "./spreadsheet-scenario-helpers";

const DATASET = "retail-pnl-outlook";
const WORKBOOK = storedWorkbook(DATASET);
const INPUT_LINES = inputLinesOf(storedRows(DATASET, RetailPnlLineSchema));
const AMOUNT = new Intl.NumberFormat("en-MY", { maximumFractionDigits: 1 });

/** A number the sheet shows, read back. */
function amountAt(rowId: string, columnId: string): number {
  return Number(shownAt(WORKBOOK, "outlook", rowId, columnId).replaceAll(",", "").replace("−", "-"));
}

/** The forecast the workbook seeds for store sales, October to December. */
function seededForecast(): number {
  const storeSales = sheetRecords(WORKBOOK, "outlook").find((record) => record.id === "storeSales");
  return RETAIL_PNL_FORECAST_MONTHS.reduce((sum, month) => sum + (numberOf(storeSales?.cells.get(month)) ?? 0), 0);
}

let consoleError: ReturnType<typeof vi.spyOn>;

beforeEach((): void => {
  consoleError = vi.spyOn(console, "error");
});

afterEach((): void => {
  cleanup();
  expect(consoleError).not.toHaveBeenCalled();
  consoleError.mockRestore();
});

describe("SpreadsheetScenario15Example", () => {
  installJsdomUiShims();
  useSheetViewport();

  it("shows every stated check, the pinned labels, the tinted forecast, and no serious accessibility issue", async () => {
    const { container } = await renderScenario(DATASET, <SpreadsheetScenario15Example />);
    expect(screen.getByRole("grid", { name: "Retail P&L outlook" })).toBeTruthy();
    const checks = checksOf(WORKBOOK, "outlook");
    expect(checks.length).toBe(5);
    for (const check of checks) {
      expect(amountAt(check.rowId, check.columnId), check.label).toBeCloseTo(check.expected, 1);
    }
    expect(shownAt(WORKBOOK, "outlook", "netRevenue", "fullYear")).toBe(
      AMOUNT.format(checks.find((check) => check.rowId === "netRevenue" && check.columnId === "fullYear")?.expected ?? 0),
    );
    expect(cellAt(WORKBOOK, "outlook", "storeSales", "label").className).toContain("sticky");
    expect(cellAt(WORKBOOK, "outlook", "storeSales", "2026-10").className).not.toBe(
      cellAt(WORKBOOK, "outlook", "storeSales", "2026-09").className,
    );
    expect(screen.getByRole("columnheader", { name: /Oct \(F\)/u })).toBeTruthy();
    expect(await accessibilityViolations(container)).toEqual([]);
  });

  it("recalculates on a pasted forecast, and undo puts it back", async () => {
    const user = userEvent.setup();
    const { api } = await renderScenario(DATASET, <SpreadsheetScenario15Example />);
    const fullYear = amountAt("storeSales", "fullYear");
    const netRevenue = amountAt("netRevenue", "fullYear");
    await user.click(cellAt(WORKBOOK, "outlook", "storeSales", "2026-10"));
    await user.paste("1000\t2000\t3000");
    const change = 6000 - seededForecast();
    expect(amountAt("storeSales", "2026-12")).toBe(3000);
    expect(amountAt("storeSales", "fullYear")).toBeCloseTo(fullYear + change, 1);
    expect(amountAt("netRevenue", "fullYear")).toBeCloseTo(netRevenue + change, 1);
    expect(amountAt("storeSales", "variance")).toBeCloseTo(fullYear + change - amountAt("storeSales", "budget"), 1);
    await waitFor(() => {
      expect(api.cells.at(0)?.changes).toEqual([
        { rowId: "storeSales", columnId: "2026-10", value: 1000 },
        { rowId: "storeSales", columnId: "2026-11", value: 2000 },
        { rowId: "storeSales", columnId: "2026-12", value: 3000 },
      ]);
    });
    // A forecast this far under budget is past the tolerance.
    expect(cellAt(WORKBOOK, "outlook", "storeSales", "variance").className).not.toBe(
      cellAt(WORKBOOK, "outlook", "storeSales", "fullYear").className,
    );

    await user.keyboard("{Control>}z{/Control}");
    expect(amountAt("storeSales", "fullYear")).toBeCloseTo(fullYear, 1);
  });

  it("refuses an actual month and a confidence that is not a level", async () => {
    const user = userEvent.setup();
    await renderScenario(DATASET, <SpreadsheetScenario15Example />);
    await user.click(cellAt(WORKBOOK, "outlook", "storeSales", "2026-03"));
    await user.keyboard("5{Enter}");
    expect(sheetStatus()).toBe(
      "Only October to December of the input lines, and their confidence, take a value; actuals are closed.",
    );
    await user.keyboard("{Escape}");
    const confidence = screen.getByRole("grid").querySelector(`[data-row-index="0"][data-column-index="16"]`);
    if (!(confidence instanceof HTMLElement)) throw new Error("no confidence cell");
    await user.click(confidence);
    await user.keyboard("Sure{Enter}");
    expect(sheetStatus()).toBe("Confidence is High, Medium or Low.");
    await user.keyboard("{Escape}");
  });

  it("saves a confidence to its line on the API, and the sheet reads it back", async () => {
    const user = userEvent.setup();
    const { api } = await renderScenario(DATASET, <SpreadsheetScenario15Example />);
    const confidence = (): Element | null =>
      screen.getByRole("grid").querySelector(`[data-row-index="0"][data-column-index="16"]`);
    const cell = confidence();
    if (!(cell instanceof HTMLElement)) throw new Error("no confidence cell");
    await user.click(cell);
    await user.keyboard("High{Enter}");

    await waitFor(() => {
      expect(api.changes.at(0)).toMatchObject({
        datasetId: DATASET,
        rowId: "storeSales",
        change: { changes: { confidence: "High" } },
      });
    });
    expect(api.cells).toEqual([]);
    await waitFor(() => {
      expect(confidence()?.textContent).toBe("High");
    });
  });
});

describe("the outlook rules", () => {
  it("takes the forecast months and the confidence of input lines only", () => {
    expect(isOutlookInput(INPUT_LINES, { rowId: "storeSales", columnId: "2026-11" })).toBe(true);
    expect(isOutlookInput(INPUT_LINES, { rowId: "storeSales", columnId: "confidence" })).toBe(true);
    expect(isOutlookInput(INPUT_LINES, { rowId: "storeSales", columnId: "2026-01" })).toBe(false);
    expect(isOutlookInput(INPUT_LINES, { rowId: "netRevenue", columnId: "2026-11" })).toBe(false);
  });

  it("takes amounts of 0 or more and the three confidence levels", () => {
    expect(checkOutlookInput({ columnId: "2026-10", value: 10 })).toEqual({ ok: true });
    expect(checkOutlookInput({ columnId: "2026-10", value: -1 }).ok).toBe(false);
    expect(checkOutlookInput({ columnId: "2026-10", value: null }).ok).toBe(false);
    expect(checkOutlookInput({ columnId: "confidence", value: "Low" })).toEqual({ ok: true });
    expect(checkOutlookInput({ columnId: "confidence", value: null })).toEqual({ ok: true });
    expect(checkOutlookInput({ columnId: "confidence", value: 3 }).ok).toBe(false);
  });
});
