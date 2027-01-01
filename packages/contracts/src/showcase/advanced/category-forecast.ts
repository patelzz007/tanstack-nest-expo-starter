// The lines of the showcase's category-forecast dataset (Advanced scenario 19), as
// `/showcase-datasets/category-forecast` serves them: each department's categories forecast month by month from last
// year's sales and a growth against last year, with the year's outlook against plan. The dataset's workbook holds the
// same model as formulas. The API stores them as plain JSON; a sheet parses them with this schema.

import { z } from "zod";

import { SHOWCASE_MONTHS, type ShowcaseMonth } from "./showcase-calendar.js";

/** The forecast months (`2026-01` …). */
export const CATEGORY_FORECAST_MONTHS: readonly string[] = SHOWCASE_MONTHS.map((month: ShowcaseMonth): string => month.id);

/** The growth a line may take, in whole percent. */
export const CATEGORY_GROWTH_RANGE: { readonly min: number; readonly max: number } = { min: -10, max: 15 };

/** One line: a department's category. Money is in sen. */
export const CategoryForecastRowSchema = z.object({
  id: z.string(),
  department: z.string(),
  category: z.string(),
  growth: z.int().min(CATEGORY_GROWTH_RANGE.min).max(CATEGORY_GROWTH_RANGE.max),
  lastYear: z.record(z.string(), z.int().min(0)),
  forecast: z.record(z.string(), z.int().min(0)),
  outlook: z.int().min(0),
  plan: z.int().positive(),
  outlookVsPlan: z.number().min(0),
});
export type CategoryForecastRow = z.output<typeof CategoryForecastRowSchema>;
