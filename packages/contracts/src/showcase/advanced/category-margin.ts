// The rows of the showcase's category-margin dataset (Advanced scenario 24), as `/showcase-datasets/category-margin`
// serves them: four departments, their twelve categories and 36 lines as one tree (`parentId`), each with its own
// ready-made figures. The API stores them as plain JSON, each month's margin rate and revenue as a field of its own
// (`margin-2026-01`, `revenue-2026-01`, D1) so that it sorts the month columns; a table reads them back by month with
// this schema.

import { z } from "zod";

import { SHOWCASE_MONTHS, type ShowcaseMonth } from "./showcase-calendar.js";
import { flatField, flatMap } from "./showcase-flat-fields.js";

/** The month columns: `2026-01` … `2026-12`. */
export const CATEGORY_MARGIN_MONTHS: readonly string[] = SHOWCASE_MONTHS.map((month: ShowcaseMonth): string => month.id);

/** The field of a month's margin rate: `margin-2026-01`. */
export function marginMonthField(month: string): string {
  return flatField("margin", month);
}

/** The field of a month's revenue: `revenue-2026-01`. */
export function revenueMonthField(month: string): string {
  return flatField("revenue", month);
}

/** The weeks of the promotion band. */
export const CATEGORY_MARGIN_WEEKS = 52;

/** One row of the tree, its months read back by month. Money is in sen; rates are percentages; moves are basis points. */
export const CategoryMarginRecordSchema = z.object({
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
export type CategoryMarginRow = z.output<typeof CategoryMarginRecordSchema>;

/** One row as the API serves it, a field per month's margin and revenue, read into a `CategoryMarginRow`. */
export const CategoryMarginRowSchema = CategoryMarginRecordSchema.omit({ revenue: true, margin: true })
  .catchall(z.json())
  .transform((row, context): CategoryMarginRow => ({
    id: row.id,
    parentId: row.parentId,
    depth: row.depth,
    path: row.path,
    name: row.name,
    revenue: flatMap(row, "revenue", CATEGORY_MARGIN_MONTHS, z.int().min(0), context),
    grossProfit: row.grossProfit,
    margin: flatMap(row, "margin", CATEGORY_MARGIN_MONTHS, z.number(), context),
    yearRevenue: row.yearRevenue,
    yearProfit: row.yearProfit,
    marginRate: row.marginRate,
    priorYearRevenue: row.priorYearRevenue,
    priorYearProfit: row.priorYearProfit,
    momBps: row.momBps,
    yoyBps: row.yoyBps,
    promoWeeks: row.promoWeeks,
  }));
