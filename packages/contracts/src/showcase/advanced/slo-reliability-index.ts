// The rows of the showcase's slo-reliability-index dataset (Advanced scenario 4), as
// `/showcase-datasets/slo-reliability-index` serves them: one row per service-level objective, with ninety days of
// levels and the error budget left. The API stores them as plain JSON; a table parses them with this schema.

import { z } from "zod";

/** The public description's count of SLOs. */
export const SLO_COUNT = 18;

/** The days of the trend. */
export const SLO_TREND_DAYS = 90;

export const SloStateSchema = z.enum(["exhausted", "at-risk", "healthy"]);

/** One SLO. Levels are percentages (99.95 is 99.95 %); the budget left is a percentage of the budget. */
export const SloRowSchema = z.object({
  id: z.string(),
  service: z.string(),
  name: z.string(),
  owner: z.string(),
  objective: z.number().min(90).max(100),
  window: z.enum(["7d", "28d", "30d", "90d"]),
  level: z.number().min(0).max(100),
  dailyLevels: z.array(z.number().min(0).max(100)).length(SLO_TREND_DAYS),
  budgetLeft: z.number().min(0).max(100),
  state: SloStateSchema,
  muted: z.boolean(),
});
export type SloRow = z.output<typeof SloRowSchema>;
