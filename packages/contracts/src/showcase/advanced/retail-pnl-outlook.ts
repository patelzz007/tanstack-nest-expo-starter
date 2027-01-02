// The lines of the showcase's retail-pnl-outlook dataset (Advanced scenario 15), as
// `/showcase-datasets/retail-pnl-outlook` serves them: 18 lines in 5 sections over the 12 months of 2026, January to
// September actuals and October to December the forecast. The dataset's workbook holds the subtotals, margins and
// variance as formulas. The API stores them as plain JSON; a sheet parses them with this schema.

import { z } from "zod";

import { SHOWCASE_MONTHS, type ShowcaseMonth } from "./showcase-calendar.js";

/** The month columns' ids (`2026-01` …). */
export const RETAIL_PNL_MONTHS: readonly string[] = SHOWCASE_MONTHS.map((month: ShowcaseMonth): string => month.id);

/** January to September: actuals, read-only. */
export const RETAIL_PNL_ACTUAL_MONTHS: readonly string[] = RETAIL_PNL_MONTHS.slice(0, 9);

/** October to December: the forecast, editable on input lines. */
export const RETAIL_PNL_FORECAST_MONTHS: readonly string[] = RETAIL_PNL_MONTHS.slice(9);

/** A variance past this share of the budget is flagged. */
export const RETAIL_PNL_TOLERANCE_PERCENT = 5;

/** One line of the outlook. `months` and `budget` hold the typed inputs in sen (null where the cell is a formula). */
export const RetailPnlLineSchema = z.object({
  id: z.string(),
  section: z.enum(["Revenue", "Cost of sales", "Gross margin", "Operating expenses", "Profit"]),
  label: z.string(),
  kind: z.enum(["input", "subtotal", "computed", "rate"]),
  format: z.enum(["currency", "percentage"]),
  editable: z.boolean(),
  months: z.record(z.string(), z.int().nullable()),
  budget: z.int().nullable(),
  confidence: z.enum(["High", "Medium", "Low"]).nullable(),
});
export type RetailPnlLine = z.output<typeof RetailPnlLineSchema>;
