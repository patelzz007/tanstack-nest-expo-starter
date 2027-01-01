// The rows of the showcase's category-margin dataset (Advanced scenario 24), as `/showcase-datasets/category-margin`
// serves them: four departments, their twelve categories and 36 lines as one tree (`parentId`), each with its own
// ready-made figures. The API stores them as plain JSON; a table parses them with this schema.

import { z } from "zod";

import { SHOWCASE_MONTHS, type ShowcaseMonth } from "./showcase-calendar.js";

/** The month columns: `2026-01` … `2026-12`. */
export const CATEGORY_MARGIN_MONTHS: readonly string[] = SHOWCASE_MONTHS.map((month: ShowcaseMonth): string => month.id);

/** The weeks of the promotion band. */
export const CATEGORY_MARGIN_WEEKS = 52;

/** One row of the tree. Money is in sen; rates are percentages; moves are basis points. */
export const CategoryMarginRowSchema = z.object({
  id: z.string(),
  parentId: z.string().nullable(),
  depth: z.int().min(0).max(2),
  path: z.array(z.string()).min(1).max(3),
  name: z.string(),
  revenue: z.record(z.string(), z.int().min(0)),
  grossProfit: z.record(z.string(), z.int()),
  margin: z.record(z.string(), z.number()),
  yearRevenue: z.int().min(0),
  yearProfit: z.int(),
  marginRate: z.number(),
  priorYearRevenue: z.int().min(0),
  priorYearProfit: z.int(),
  momBps: z.int(),
  yoyBps: z.int(),
  promoWeeks: z.array(z.int().min(0).max(1)).length(CATEGORY_MARGIN_WEEKS),
});
export type CategoryMarginRow = z.output<typeof CategoryMarginRowSchema>;
