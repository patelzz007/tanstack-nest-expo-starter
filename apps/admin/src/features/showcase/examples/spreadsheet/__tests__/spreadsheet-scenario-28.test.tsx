// @vitest-environment jsdom
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vite-plus/test";

import {
  familyBudgetSheets,
  SpreadsheetScenario28Example,
  validateBudgetAmount,
} from "@/features/showcase/examples/spreadsheet/spreadsheet-scenario-28";
import { showcaseColumnHintsOf } from "@/features/showcase/utils/showcase-presentation";

import { pageViolations, useScenarioHarness } from "../../data-table/__tests__/data-table-scenario-16-30-harness";
import { storedDataset } from "../../data-table/__tests__/data-table-scenario-api";
import { sheetCell, shownAt, statusText, tabNames, useWideViewport } from "./spreadsheet-scenario-19-28-harness";
import { renderScenario, storedWorkbook } from "./spreadsheet-scenario-helpers";

const DATASET = "family-budget";

useScenarioHarness();
useWideViewport();

/** The row, counted from 1, of a line on a month's sheet. */
function rowOf(lineId: string): string {
  const index = familyBudgetSheets(
    storedWorkbook(DATASET),
    showcaseColumnHintsOf(storedDataset(DATASET).meta.columns),
  ).records.findIndex((record): boolean => record.id === lineId);
  return String(index + 1);
}

describe("scenario 28, Family Budget", () => {
  it("opens January among fourteen sheets, in ringgit, under the year's key figures", async () => {
    await renderScenario(DATASET, <SpreadsheetScenario28Example />);
    expect(screen.getByRole("grid", { name: "Family budget" })).toBeDefined();
    expect(tabNames()).toEqual([
      "Jan",
      "Feb",
      "Mar",
      "Apr",
      "May",
      "Jun",
      "Jul",
      "Aug",
      "Sep",
      "Oct",
      "Nov",
      "Dec",
      "Year",
      "NetWorth",
    ]);
    expect(shownAt(`A${rowOf("salary")}`)).toBe("Salaries");
    expect(shownAt(`C${rowOf("salary")}`)).toMatch(/^RM /u);
    expect(screen.getByRole("region", { name: "Family budget key figures" })).toBeDefined();
    expect(await pageViolations()).toEqual([]);
  });

  it("moves the year when a month's actual changes, refuses a negative amount, and shows the net worth", async () => {
    const user = userEvent.setup();
    const { api } = await renderScenario(DATASET, <SpreadsheetScenario28Example />);
    const salary = rowOf("salary");
    await user.click(screen.getByRole("tab", { name: "Year" }));
    const before = shownAt(`C${salary}`);
    await user.click(screen.getByRole("tab", { name: "Jan" }));
    await user.click(sheetCell(`C${salary}`));
    await user.keyboard("0{Enter}");
    await waitFor(() => {
      expect(api.cells.at(0)).toEqual({
        datasetId: DATASET,
        sheetId: "m01",
        changes: [{ rowId: "salary", columnId: "actual", value: 0 }],
      });
    });
    await user.click(screen.getByRole("tab", { name: "Year" }));
    expect(shownAt(`C${salary}`)).not.toBe(before);
    await user.click(screen.getByRole("tab", { name: "Jan" }));
    await user.click(sheetCell(`B${salary}`));
    await user.keyboard("-1{Enter}");
    expect(statusText()).toBe("An amount cannot be negative.");
    await user.keyboard("{Escape}");
    await user.click(screen.getByRole("tab", { name: "NetWorth" }));
    expect(shownAt("A12")).toBe("Net worth");
    expect(shownAt("C12")).toMatch(/RM/u);
  });

  it("takes no negative amount", () => {
    const at = { sheetId: "m01", rowId: "salary", columnId: "actual" };
    expect(validateBudgetAmount({ ...at, value: 10, text: "10" })).toEqual({ ok: true });
    expect(validateBudgetAmount({ ...at, value: -10, text: "-10" }).ok).toBe(false);
  });
});
