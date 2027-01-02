// The rows of the showcase's product-kpi-grid dataset (Advanced scenario 8), as `/showcase-datasets/product-kpi-grid`
// serves them: one row per product, with its revenue, margin and discount against the guardrails, a revenue trend,
// a promotion calendar and its presence in ten markets. The API stores them as plain JSON; a table parses them with
// this schema.

import { z } from "zod";

/** The public description's count of products. */
export const PRODUCT_KPI_COUNT = 29;

/** The weeks of the revenue trend, and of the promotion calendar. */
export const PRODUCT_KPI_TREND_WEEKS = 12;

export const PRODUCT_KPI_PROMO_WEEKS = 26;

/** The ten markets of the dot map, by ISO 3166 code. */
export const PRODUCT_KPI_MARKETS: readonly string[] = ["MY", "SG", "ID", "TH", "PH", "VN", "JP", "KR", "AU", "NZ"];

/** The guardrails' starting values: revenue at least RM 60,000 (in sen), margin at least 25 %, discount at most 20 %. */
export const PRODUCT_KPI_GUARDRAILS = { minRevenue: 6_000_000, minMargin: 25, maxDiscount: 20 };

/** One product. Money is in sen; `weeklyRevenue` too. `promoWeeks` and `marketPresence` are 0/1 and 0–3 marks. */
export const ProductKpiRowSchema = z.object({
  id: z.string(),
  name: z.string(),
  sku: z.string(),
  category: z.string(),
  image: z.null(),
  revenue: z.int().min(0),
  weeklyRevenue: z.array(z.int().min(0)).length(PRODUCT_KPI_TREND_WEEKS),
  revenueChange: z.number(),
  margin: z.number(),
  discount: z.number().min(0).max(100),
  promoWeeks: z.array(z.union([z.literal(0), z.literal(1)])).length(PRODUCT_KPI_PROMO_WEEKS),
  marketPresence: z.array(z.int().min(0).max(3)).length(PRODUCT_KPI_MARKETS.length),
  /** How many of the 26 weeks are on promotion: stored, so the API sorts the calendar by it. */
  promoWeekCount: z.int().min(0).max(PRODUCT_KPI_PROMO_WEEKS),
  /** The ten markets' presence marks added up (0–30): stored, so the API sorts the dot map by it. */
  marketPresenceTotal: z
    .int()
    .min(0)
    .max(PRODUCT_KPI_MARKETS.length * 3),
  status: z.enum(["scale", "maintain", "fix", "exit"]),
  decision: z.enum(["undecided", "keep", "promote", "reprice", "delist"]),
});
export type ProductKpiRow = z.output<typeof ProductKpiRowSchema>;
