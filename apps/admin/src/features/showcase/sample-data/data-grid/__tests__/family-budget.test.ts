import { createFormulaEngine } from "@repo/ui-kit-logic";
import { describe, expect, it } from "vite-plus/test";

import { FAMILY_BUDGET_ACTUAL_MONTHS, FAMILY_BUDGET_MONTHS, familyBudgetDataset } from "../scenarios/family-budget";
import { sumMinorUnits } from "../toolkit/sample-values";
import { checkDataset, fingerprintOf } from "./dataset-checks";

describe("scenario 28, Family Budget", () => {
  it("passes every dataset check, its workbook included", () => {
    checkDataset(familyBudgetDataset);
  });

  it("types plans every month and actuals until September; the rest is forecast by formula", () => {
    const lines = familyBudgetDataset.rows().toArray();
    expect(lines.filter((line): boolean => line.kind === "rail").map((line): string => line.label)).toEqual([
      "Income",
      "Bills",
      "Expenses",
      "Savings",
      "Debt",
    ]);
    for (const line of lines) {
      FAMILY_BUDGET_MONTHS.forEach((month, index): void => {
        expect(line.plan[month] !== null).toBe(line.kind === "input");
        expect(line.actual[month] !== null).toBe(line.kind === "input" && index < FAMILY_BUDGET_ACTUAL_MONTHS);
      });
    }
    const cashFlow = lines.find((line): boolean => line.kind === "total");
    const income = lines.find((line): boolean => line.id === "incomeTotal");
    expect(cashFlow?.trend).toHaveLength(12);
    expect(sumMinorUnits(income?.trend ?? [])).toBe(
      familyBudgetDataset.kpis(lines).find((kpi): boolean => kpi.id === "income")?.value.current,
    );
  });

  it("has a sheet per month, a Year sheet and the net-worth calculator, linked across sheets", () => {
    const workbook = familyBudgetDataset.workbook?.();
    expect(workbook?.sheets.map((sheet): string => sheet.name)).toEqual([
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
    // Money is in ringgit, as the Spreadsheet reads it: a whole sen is two decimal places.
    const salary = workbook?.cells.find(
      (edit): boolean => edit.cell.sheetId === "m01" && edit.cell.rowId === "salary" && edit.cell.columnId === "actual",
    );
    const [january] = FAMILY_BUDGET_MONTHS;
    const salaryRow = familyBudgetDataset
      .rows()
      .toArray()
      .find((line): boolean => line.id === "salary");
    expect(salary?.input).toEqual({ kind: "number", value: (salaryRow?.actual[january] ?? Number.NaN) / 100 });
    const engine = createFormulaEngine(workbook ?? {});
    // Editing one month's actual moves the year and the net worth.
    const before = engine.valueOf({ sheetId: "net-worth", rowId: "netWorth", columnId: "closing" });
    const result = engine.execute({
      kind: "set-cell-inputs",
      edits: [{ cell: { sheetId: "m01", rowId: "salary", columnId: "actual" }, input: { kind: "number", value: 0 } }],
    });
    expect(result.ok).toBe(true);
    const after = engine.valueOf({ sheetId: "net-worth", rowId: "netWorth", columnId: "closing" });
    expect(before.kind === "number" && after.kind === "number" && after.value < before.value).toBe(true);
    expect(fingerprintOf(familyBudgetDataset)).toMatchInlineSnapshot(`"6ba81182"`);
  });
});
