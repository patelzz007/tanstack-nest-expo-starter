// The lines of the showcase's family-budget dataset (Advanced scenario 28), as `/showcase-datasets/family-budget`
// serves them: a household's income, bills, expenses, savings and debt, with typed plan and actual amounts per month
// and a twelve-month cash-flow trend. The dataset's workbook has a sheet per month, a year sheet and a net-worth
// calculator. The API stores them as plain JSON; a sheet parses them with this schema.

import { z } from "zod";

import { SHOWCASE_MONTHS, type ShowcaseMonth } from "./showcase-calendar.js";

/** The month columns of the lines, `2026-01` … `2026-12`. */
export const FAMILY_BUDGET_MONTHS: readonly string[] = SHOWCASE_MONTHS.map((month: ShowcaseMonth): string => month.id);

/** How many months have typed actuals; the rest forecast the plan. */
export const FAMILY_BUDGET_ACTUAL_MONTHS = 9;

/** One line of the budget. `plan` and `actual` hold the typed inputs in sen (null where the cell is a formula). */
export const FamilyBudgetLineSchema = z.object({
  id: z.string(),
  rail: z.enum(["Income", "Bills", "Expenses", "Savings", "Debt"]).nullable(),
  label: z.string(),
  kind: z.enum(["rail", "input", "subtotal", "total"]),
  plan: z.record(z.string(), z.int().nullable()),
  actual: z.record(z.string(), z.int().nullable()),
  trend: z.array(z.int()).length(12),
});
export type FamilyBudgetLine = z.output<typeof FamilyBudgetLineSchema>;
