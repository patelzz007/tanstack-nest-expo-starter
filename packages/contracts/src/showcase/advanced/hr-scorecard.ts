// The rows of the showcase's hr-scorecard dataset (Advanced scenario 13), as `/showcase-datasets/hr-scorecard` serves
// them: one row per people KPI, with its actual against target, its index and twelve months of trend. The API stores
// them as plain JSON; a table parses them with this schema.

import { z } from "zod";

/** The KPI groups, in the order the scorecard lists them. */
export const HR_SCORECARD_GROUPS: readonly string[] = [
  "Talent acquisition",
  "Retention",
  "Learning",
  "Engagement",
  "Diversity and inclusion",
  "Compensation",
];

/** How a KPI is measured. */
export const HrKpiUnitSchema = z.enum(["percent", "days", "count", "score"]);

/** One KPI. `index` is 100 on target, above it when better than target (for either polarity). */
export const HrScorecardRowSchema = z.object({
  id: z.string(),
  group: z.string(),
  kpi: z.string(),
  unit: HrKpiUnitSchema,
  polarity: z.enum(["higher", "lower"]),
  owner: z.string(),
  actual: z.number().min(0),
  target: z.number().positive(),
  index: z.number().min(0),
  status: z.enum(["on-track", "at-risk", "off-track"]),
  trend: z.array(z.number().min(0)).length(12),
});
export type HrScorecardRow = z.output<typeof HrScorecardRowSchema>;
