// The rows of the showcase's regional-store-pnl dataset (Advanced scenario 2), as
// `/showcase-datasets/regional-store-pnl` serves them: a tree of the country, its regions, states and stores, each
// with its revenue against plan and its profit against last year. The API stores them as plain JSON; a table parses
// them with this schema.

import { z } from "zod";

/** Stores in each state: fixed, so the tree always has the same shape (1 + 5 + 16 + 48 rows). */
export const REGIONAL_STORES_PER_STATE = 3;

/** One node of the geography tree. Money is in sen; the percentages are in percent. */
export const RegionalStoreRowSchema = z.object({
  id: z.string(),
  parentId: z.string().nullable(),
  depth: z.int().min(0).max(3),
  level: z.enum(["country", "region", "state", "store"]),
  name: z.string(),
  revenue: z.int().min(0),
  plan: z.int().positive(),
  attainment: z.number().min(0),
  profit: z.int(),
  profitLastYear: z.int(),
  profitChange: z.int(),
  profitChangePercent: z.number(),
  margin: z.number(),
});
export type RegionalStoreRow = z.output<typeof RegionalStoreRowSchema>;
