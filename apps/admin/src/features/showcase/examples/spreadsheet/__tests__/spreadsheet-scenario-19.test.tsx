// @vitest-environment jsdom
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vite-plus/test";

import {
  categoryForecastSheets,
  SpreadsheetScenario19Example,
  validateForecastCell,
} from "@/features/showcase/examples/spreadsheet/spreadsheet-scenario-19";
import { showcaseColumnHintsOf } from "@/features/showcase/utils/showcase-presentation";

import { pageViolations, useScenarioHarness } from "../../data-table/__tests__/data-table-scenario-16-30-harness";
import { storedDataset } from "../../data-table/__tests__/data-table-scenario-api";
import { sheetCell, shownAt, statusText, tabNames, useWideViewport } from "./spreadsheet-scenario-19-28-harness";
import { renderScenario, storedWorkbook } from "./spreadsheet-scenario-helpers";

const DATASET = "category-forecast";

useScenarioHarness();
useWideViewport();

/** A validation input for one cell. */
function input(columnId: string, text: string): Parameters<typeof validateForecastCell>[0] {
  return { sheetId: "forecast", rowId: "r", columnId, value: text === "" ? null : Number(text), text };
}

describe("scenario 19, Category Forecast", () => {
  it("opens the Forecast sheet in ringgit beside last year's, under the key figures", async () => {
    await renderScenario(DATASET, <SpreadsheetScenario19Example />);
    expect(screen.getByRole("grid", { name: "Category forecast" })).toBeDefined();
    expect(tabNames()).toEqual(["Forecast", "LastYear"]);
    expect(shownAt("A1")).toMatch(/·/u);
    expect(shownAt("C1")).toMatch(/^RM /u);
    expect(shownAt("A19")).toBe("Total");
    expect(screen.getByRole("region", { name: "Category forecast key figures" })).toBeDefined();
    expect(await pageViolations()).toEqual([]);
  });

  it("recalculates a line's months when its growth changes, and refuses a growth out of range", async () => {
    const user = userEvent.setup();
    const { api } = await renderScenario(DATASET, <SpreadsheetScenario19Example />);
    const before = shownAt("C1");
    await user.click(sheetCell("B1"));
    await user.keyboard("15{Enter}");
    expect(shownAt("C1")).not.toBe(before);
    await waitFor(() => {
      expect(api.changes.at(0)).toMatchObject({ datasetId: DATASET, rowId: "D1C1", change: { changes: { growth: 15 } } });
    });
    expect(api.cells).toEqual([]);
    await user.click(sheetCell("B2"));
    await user.keyboard("40{Enter}");
    expect(statusText()).toBe("Growth is a whole percentage from -10 to 15.");
  });

  it("keeps the workbook's order, so every formula reads the cell it was written for", () => {
    const sheets = categoryForecastSheets(storedWorkbook(DATASET), showcaseColumnHintsOf(storedDataset(DATASET).meta.columns));
    expect(sheets.columns.map((column) => column.id).slice(0, 3)).toEqual(["label", "growth", "2026-01"]);
    expect(sheets.columns.at(2)?.formulas).toBe(true);
    expect(sheets.sheets.at(0)?.columns.at(0)?.label).toBe("Department · category");
  });

  it("takes a whole growth in range, and no negative amount", () => {
    expect(validateForecastCell(input("growth", "15"))).toEqual({ ok: true });
    expect(validateForecastCell(input("growth", "-11")).ok).toBe(false);
    expect(validateForecastCell(input("growth", "2.5")).ok).toBe(false);
    expect(validateForecastCell(input("growth", "")).ok).toBe(false);
    expect(validateForecastCell({ ...input("growth", "5"), rowId: "total" })).toEqual({
      ok: false,
      message: "A growth is typed on a category's line; the total adds them up.",
    });
    expect(validateForecastCell(input("plan", "-1"))).toEqual({ ok: false, message: "An amount cannot be negative." });
    expect(validateForecastCell(input("plan", "100"))).toEqual({ ok: true });
  });
});
