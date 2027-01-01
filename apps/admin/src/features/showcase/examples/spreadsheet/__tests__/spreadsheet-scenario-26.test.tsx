// @vitest-environment jsdom
import { ProjectBudgetRowSchema } from "@repo/contracts/showcase";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vite-plus/test";

import {
  projectBudgetSheet,
  SpreadsheetScenario26Example,
  validateBudgetCell,
} from "@/features/showcase/examples/spreadsheet/spreadsheet-scenario-26";

import { pageViolations, useScenarioHarness } from "../../data-table/__tests__/data-table-scenario-16-30-harness";
import { storedRows } from "../../data-table/__tests__/data-table-scenario-api";
import { sheetCell, shownAt, statusText, useWideViewport } from "./spreadsheet-scenario-19-28-harness";
import { renderScenario, storedWorkbook } from "./spreadsheet-scenario-helpers";

const DATASET = "project-budget";
const ROWS = storedRows(DATASET, ProjectBudgetRowSchema);

useScenarioHarness();
useWideViewport();

/** The projects, in the sheet's order. */
const PROJECTS = ROWS.filter((row): boolean => row.depth === 0);

/** A validation input for one cell. */
function input(columnId: string, text: string, value: string | number | null): Parameters<typeof validateBudgetCell>[0] {
  return { sheetId: "budget", rowId: "p", columnId, value, text };
}

describe("scenario 26, Project Budget", () => {
  it("lists the eight projects in ringgit, flags each one at risk, and keeps their decisions", async () => {
    await renderScenario(DATASET, <SpreadsheetScenario26Example />);
    expect(screen.getByRole("grid", { name: "Project budget" })).toBeDefined();
    expect(shownAt("B1")).toMatch(/^RM /u);
    PROJECTS.forEach((project, index): void => {
      const row = String(index + 1);
      expect(shownAt(`J${row}`)).toBe(project.atRisk ? "1" : "0");
      expect(shownAt(`K${row}`)).toBe(project.decision ?? "");
    });
    expect(shownAt("A9")).toBe("Total");
    expect(shownAt("J9")).toBe(String(PROJECTS.filter((project): boolean => project.atRisk).length));
    expect(screen.getByRole("region", { name: "Project budget key figures" })).toBeDefined();
    expect(await pageViolations()).toEqual([]);
  });

  it("flags a project at risk once its estimate to complete passes its budget and contingency", async () => {
    const user = userEvent.setup();
    await renderScenario(DATASET, <SpreadsheetScenario26Example />);
    const index = PROJECTS.findIndex((project): boolean => !project.atRisk);
    const row = String(index + 1);
    await user.click(sheetCell(`E${row}`));
    await user.keyboard("99999999{Enter}");
    expect(shownAt(`J${row}`)).toBe("1");
    await user.click(sheetCell(`K${row}`));
    await user.keyboard("spend more{Enter}");
    expect(statusText()).toBe("A decision is cover, adjust or hold.");
  });

  it("adds the decision after the workbook's columns, so no formula's reference moves", () => {
    const sheet = projectBudgetSheet(storedWorkbook(DATASET), ROWS);
    expect(sheet.sheetName).toBe("Budget");
    expect(sheet.columns.map((column) => column.id)).toEqual([
      "name",
      "budget",
      "committed",
      "actual",
      "estimateToComplete",
      "contingency",
      "forecast",
      "remaining",
      "burn",
      "atRisk",
      "decision",
    ]);
  });

  it("takes cover, adjust, hold or no decision, and no negative amount", () => {
    expect(validateBudgetCell(input("decision", " Hold ", "Hold"))).toEqual({ ok: true });
    expect(validateBudgetCell(input("decision", "", null))).toEqual({ ok: true });
    expect(validateBudgetCell(input("decision", "later", "later")).ok).toBe(false);
    expect(validateBudgetCell(input("budget", "-5", -5)).ok).toBe(false);
    expect(validateBudgetCell(input("budget", "5", 5))).toEqual({ ok: true });
  });
});
