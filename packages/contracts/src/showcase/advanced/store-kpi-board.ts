// The rows of the showcase's store-kpi-board dataset (Advanced scenario 16), as `/showcase-datasets/store-kpi-board`
// serves them: 94 stores in ten markets, with this month's figures against the prior year and a year of monthly sales
// changes. The API stores them as plain JSON; a table parses them with this schema.

import { z } from "zod";

import { SHOWCASE_MONTHS, type ShowcaseMonth } from "./showcase-calendar.js";

/** The store formats. */
export const StoreFormatSchema = z.enum(["Flagship", "Mall", "Street", "Outlet", "Express"]);
export type StoreFormat = z.output<typeof StoreFormatSchema>;

/** The month columns of the dot matrix (`2026-01` …). */
export const STORE_KPI_MONTHS: readonly string[] = SHOWCASE_MONTHS.map((month: ShowcaseMonth): string => month.id);

/** One store. Money is in sen; changes are percentages against the same month of the prior year. */
export const StoreKpiRowSchema = z.object({
  id: z.string(),
  store: z.string(),
  country: z.string(),
  countryCode: z.string().length(2),
  flag: z.string(),
  format: StoreFormatSchema,
  sales: z.int().min(0),
  salesPriorYear: z.int().positive(),
  salesChange: z.number(),
  transactions: z.int().positive(),
  basket: z.int().min(0),
  conversion: z.number().min(0).max(100),
  margin: z.number(),
  monthlySalesChange: z.record(z.string(), z.number()),
  goalPace: z.number().min(0).max(150),
});
export type StoreKpiRow = z.output<typeof StoreKpiRowSchema>;
