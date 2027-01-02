// The rows of the showcase's stock-mix dataset (Advanced scenario 6), as `/showcase-datasets/stock-mix` serves them:
// each store's plan for the first season, with its category shares against the target mix and the order it would
// stage. The dataset's workbook has one sheet per season. The API stores them as plain JSON; a sheet parses them with
// this schema.

import { z } from "zod";

/** The category columns, in order. */
export const STOCK_MIX_CATEGORIES: readonly string[] = ["apparel", "footwear", "homeware", "beauty", "electronics", "toys"];

/** The seasons, one workbook sheet each (sheet names a formula can write without quotes). */
export const STOCK_MIX_SEASONS: readonly { readonly id: string; readonly name: string }[] = [
  { id: "cny", name: "CNY" },
  { id: "raya", name: "Raya" },
  { id: "mid-year", name: "MidYear" },
  { id: "year-end", name: "YearEnd" },
];

/** One store's plan for the first season. Shares are whole percentages that add up to 100. */
export const StockMixRowSchema = z.object({
  id: z.string(),
  store: z.string(),
  region: z.string(),
  format: z.enum(["Mall", "High street", "Outlet"]),
  capacity: z.int().positive(),
  shares: z.record(z.string(), z.int().min(0).max(100)),
  targetShares: z.record(z.string(), z.int().min(0).max(100)),
  total: z.literal(100),
  orderUnits: z.record(z.string(), z.int().min(0)),
  orderStatus: z.enum(["draft", "staged", "submitted"]),
});
export type StockMixRow = z.output<typeof StockMixRowSchema>;
