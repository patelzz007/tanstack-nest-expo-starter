// @vitest-environment jsdom
// Scenario 7, Fourplex Pro Forma, used: year 1's stated checks hold in the rendered Pro Forma, a year-1 expense edit
// recalculates the subtotals and undo puts it back, a worked-out cell and a bad rate are refused, a rent typed on the
// Assumptions tab reaches the Pro Forma through its named range, the horizon picker shows 5 to 20 years and keeps
// what was typed, and axe finds nothing serious.
import { FourplexLineSchema } from "@repo/contracts/showcase";
import { cleanup, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

import {
  checkFourplexInput,
  DEFAULT_HORIZON,
  horizonOf,
  inputLinesOf,
  isFourplexInput,
  proFormaColumns,
  SpreadsheetScenario07Example,
  unitOf,
} from "@/features/showcase/examples/spreadsheet/spreadsheet-scenario-07";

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

const DATASET = "fourplex-pro-forma";
const WORKBOOK = storedWorkbook(DATASET);
const INPUT_LINES = inputLinesOf(storedRows(DATASET, FourplexLineSchema));
const AMOUNT = new Intl.NumberFormat("en-MY", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** A number the Pro Forma shows, read back. */
function amountAt(rowId: string, columnId: string): number {
  return Number(shownAt(WORKBOOK, "pro-forma", rowId, columnId).replaceAll(",", ""));
}

/** The number of year columns the Pro Forma shows. */
function yearColumns(): number {
  return screen.getAllByRole("columnheader").filter((header) => /Year \d+/u.test(header.textContent)).length;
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

describe("SpreadsheetScenario07Example", () => {
  installJsdomUiShims();
  useSheetViewport();

  it("shows year 1's stated checks, ten years, the pinned labels, and no serious accessibility issue", async () => {
    const { container } = await renderScenario(DATASET, <SpreadsheetScenario07Example />);
    expect(screen.getByRole("grid", { name: "Fourplex pro forma" })).toBeTruthy();
    const checks = checksOf(WORKBOOK, "pro-forma");
    expect(checks.length).toBe(5);
    for (const check of checks) {
      expect(shownAt(WORKBOOK, check.sheetId, check.rowId, check.columnId), check.label).toBe(AMOUNT.format(check.expected));
    }
    expect(yearColumns()).toBe(DEFAULT_HORIZON);
    expect(cellAt(WORKBOOK, "pro-forma", "roi", "label").className).toContain("sticky");
    expect(await accessibilityViolations(container)).toEqual([]);
  });

  it("recalculates on a year-1 expense, refuses a worked-out cell, and undoes", async () => {
    const user = userEvent.setup();
    const { api } = await renderScenario(DATASET, <SpreadsheetScenario07Example />);
    const expenses = amountAt("totalExpenses", "y1");
    const insurance = amountAt("insurance", "y1");
    await user.click(cellAt(WORKBOOK, "pro-forma", "insurance", "y1"));
    await user.keyboard(`${String(insurance + 1000)}{Enter}`);
    expect(amountAt("totalExpenses", "y1")).toBeCloseTo(expenses + 1000, 2);
    await waitFor(() => {
      expect(api.cells.at(0)).toEqual({
        datasetId: DATASET,
        sheetId: "pro-forma",
        changes: [{ rowId: "insurance", columnId: "y1", value: insurance + 1000 }],
      });
    });

    await user.click(cellAt(WORKBOOK, "pro-forma", "insurance", "y2"));
    await user.keyboard("5{Enter}");
    expect(sheetStatus()).toBe("Only the assumptions and year 1 of the blue lines take a value; the rest is worked out.");
    await user.keyboard("{Escape}");

    await user.keyboard("{Control>}z{/Control}");
    expect(amountAt("totalExpenses", "y1")).toBeCloseTo(expenses, 2);
  });

  it("carries a rent typed on the Assumptions tab to the Pro Forma, refusing a rate above 1", async () => {
    const user = userEvent.setup();
    await renderScenario(DATASET, <SpreadsheetScenario07Example />);
    await user.click(screen.getByRole("tab", { name: "Assumptions" }));
    // What each assumption is measured in, in the third column the example adds.
    const rentGrowth = screen.getByRole("grid").querySelector(`[data-row-index="2"][data-column-index="2"]`);
    expect(rentGrowth?.textContent).toBe("a year, as a ratio (0.03 is 3%)");
    await user.click(cellAt(WORKBOOK, "assumptions", "vacancy", "value"));
    await user.keyboard("5{Enter}");
    expect(sheetStatus()).toBe("A rate is a ratio from 0 to 1: type 0.03 for 3%.");
    await user.keyboard("{Escape}");
    await user.click(cellAt(WORKBOOK, "assumptions", "rent", "value"));
    await user.keyboard("2000{Enter}");

    await user.click(screen.getByRole("tab", { name: "Pro Forma" }));
    expect(amountAt("grossRent", "y1")).toBe(4 * 2000 * 12);
  });

  it("shows the horizon picked and keeps what was typed on both sheets", async () => {
    const user = userEvent.setup();
    await renderScenario(DATASET, <SpreadsheetScenario07Example />);
    await user.click(screen.getByRole("tab", { name: "Assumptions" }));
    await user.click(cellAt(WORKBOOK, "assumptions", "rent", "value"));
    await user.keyboard("2000{Enter}");
    await user.click(screen.getByRole("tab", { name: "Pro Forma" }));
    await user.click(cellAt(WORKBOOK, "pro-forma", "utilities", "y1"));
    await user.keyboard("1234.5{Enter}");

    await user.click(screen.getByRole("button", { name: "5 years" }));
    expect(yearColumns()).toBe(5);
    await user.click(screen.getByRole("button", { name: "5 years" }));
    expect(yearColumns()).toBe(5);
    await user.click(screen.getByRole("button", { name: "20 years" }));
    expect(yearColumns()).toBe(20);
    expect(shownAt(WORKBOOK, "pro-forma", "utilities", "y1")).toBe(AMOUNT.format(1234.5));
    expect(amountAt("grossRent", "y1")).toBe(4 * 2000 * 12);
    expect(shownAt(WORKBOOK, "pro-forma", "roi", "y20")).not.toBe("");
  });
});

describe("the fourplex rules", () => {
  it("takes the assumptions and year 1 of the input lines only", () => {
    expect(isFourplexInput(INPUT_LINES, { sheetId: "assumptions", rowId: "rent", columnId: "value" })).toBe(true);
    expect(isFourplexInput(INPUT_LINES, { sheetId: "assumptions", rowId: "rent", columnId: "label" })).toBe(false);
    expect(isFourplexInput(INPUT_LINES, { sheetId: "data", rowId: "insurance", columnId: "y1" })).toBe(true);
    expect(isFourplexInput(INPUT_LINES, { sheetId: "data", rowId: "grossRent", columnId: "y1" })).toBe(false);
    expect(isFourplexInput(INPUT_LINES, { sheetId: "Sheet2", rowId: "insurance", columnId: "y1" })).toBe(false);
  });

  it("takes numbers of 0 or more, ratios up to 1 and whole units", () => {
    expect(checkFourplexInput({ sheetId: "data", rowId: "insurance", value: 10 })).toEqual({ ok: true });
    expect(checkFourplexInput({ sheetId: "data", rowId: "insurance", value: -1 }).ok).toBe(false);
    expect(checkFourplexInput({ sheetId: "data", rowId: "insurance", value: null }).ok).toBe(false);
    expect(checkFourplexInput({ sheetId: "assumptions", rowId: "vacancy", value: 0.05 })).toEqual({ ok: true });
    expect(checkFourplexInput({ sheetId: "assumptions", rowId: "units", value: 2.5 }).ok).toBe(false);
    expect(checkFourplexInput({ sheetId: "assumptions", rowId: "units", value: 0 }).ok).toBe(false);
    expect(checkFourplexInput({ sheetId: "assumptions", rowId: "units", value: 6 })).toEqual({ ok: true });
  });

  it("reads a picked horizon and gives its columns", () => {
    expect(unitOf("rent")).toBe("RM a month, per unit");
    expect(unitOf("parking")).toBe("");
    expect(horizonOf(["15"])).toBe(15);
    expect(horizonOf([])).toBeNull();
    expect(horizonOf(["7"])).toBeNull();
    expect(proFormaColumns(5).map((column) => column.header)).toEqual(["Line", "Year 1", "Year 2", "Year 3", "Year 4", "Year 5"]);
  });
});
