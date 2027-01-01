// The rows of the showcase's weekly-kpis dataset (#51): the key-figures recipe's measures over the last eight weeks.

import { z } from "zod";

/** How a measure's values read: ringgit, a count, or a share of one. */
export const KpiUnitSchema = z.enum(["money", "count", "share"]);
export type KpiUnit = z.output<typeof KpiUnitSchema>;

/**
 * One measure: its value each week, oldest first, and its unit. `better` is `up` when a rise is good news (revenue),
 * `down` when a fall is (churn).
 */
export const WeeklyKpiRowSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  weeks: z.array(z.number()),
  better: z.enum(["up", "down"]),
  unit: KpiUnitSchema,
});
export type WeeklyKpiRow = z.output<typeof WeeklyKpiRowSchema>;
