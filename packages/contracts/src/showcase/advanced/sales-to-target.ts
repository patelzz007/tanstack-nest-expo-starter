// The rows of the showcase's sales-to-target dataset (Advanced scenario 21), as `/showcase-datasets/sales-to-target`
// serves them: one row per sales territory, with its month, quarter and year to date against target and each month's
// attainment. The API stores them as plain JSON; a table parses them with this schema.

import { z } from "zod";

import { SHOWCASE_MONTHS, type ShowcaseMonth } from "./showcase-calendar.js";

/** The month columns of the attainment strip (`2026-01` …). */
export const SALES_TO_TARGET_MONTHS: readonly string[] = SHOWCASE_MONTHS.map((month: ShowcaseMonth): string => month.id);

/** One territory. Money is in sen; attainment is actual as a percentage of target. */
export const SalesToTargetRowSchema = z.object({
  id: z.string(),
  territory: z.string(),
  region: z.string(),
  rep: z.string(),
  monthActual: z.int().min(0),
  monthTarget: z.int().positive(),
  monthVariance: z.int(),
  monthAttainment: z.number().min(0),
  quarterActual: z.int().min(0),
  quarterTarget: z.int().positive(),
  quarterVariance: z.int(),
  quarterAttainment: z.number().min(0),
  ytdActual: z.int().min(0),
  ytdTarget: z.int().positive(),
  ytdVariance: z.int(),
  ytdAttainment: z.number().min(0),
  monthlyAttainment: z.record(z.string(), z.number().min(0)),
});
export type SalesToTargetRow = z.output<typeof SalesToTargetRowSchema>;
