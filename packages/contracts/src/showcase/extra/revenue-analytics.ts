// The rows of the showcase's revenue-analytics dataset (extra scenario E4), as `/showcase-datasets/revenue-analytics`
// serves them: a year of monthly revenue facts by segment, region and channel. Money is in sen.

import { z } from "zod";

/** One month's revenue of one segment, region and channel. */
export const RevenueFactSchema = z.object({
  id: z.string(),
  period: z.string().regex(/^\d{4}-\d{2}$/u),
  periodLabel: z.string(),
  quarter: z.enum(["Q1", "Q2", "Q3", "Q4"]),
  segment: z.string(),
  region: z.string(),
  channel: z.string(),
  revenue: z.int().min(0),
  priorYearRevenue: z.int().min(0),
  forecast: z.int().min(0),
  growth: z.number(),
});
export type RevenueFact = z.output<typeof RevenueFactSchema>;
