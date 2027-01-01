// The lines of the showcase's fourplex-pro-forma dataset (Advanced scenario 7), as
// `/showcase-datasets/fourplex-pro-forma` serves them: a four-unit rental's income, expenses and returns over 20 years.
// The dataset's workbook works every year out from an assumptions sheet. The API stores them as plain JSON; a sheet
// parses them with this schema.

import { z } from "zod";

/** The year columns: `y1` … `y20`. */
export const FOURPLEX_YEARS: readonly string[] = Array.from({ length: 20 }, (_, index): string => `y${String(index + 1)}`);

/** The horizons the picker offers, in years. */
export const FOURPLEX_HORIZONS: readonly number[] = [5, 10, 15, 20];

/** One line of the pro forma. `years` holds the typed inputs in sen (null where the cell is a formula). */
export const FourplexLineSchema = z.object({
  id: z.string(),
  section: z.enum(["Income", "Expenses", "Returns"]),
  label: z.string(),
  /** A heading of a folding section, a typed input, a worked-out line, a subtotal or the ROI footer. */
  kind: z.enum(["section", "input", "computed", "subtotal", "total"]),
  format: z.enum(["currency", "percentage", "none"]),
  editable: z.boolean(),
  years: z.record(z.string(), z.int().nullable()),
});
export type FourplexLine = z.output<typeof FourplexLineSchema>;
