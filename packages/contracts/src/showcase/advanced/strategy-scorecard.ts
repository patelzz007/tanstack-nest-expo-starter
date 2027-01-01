// The rows of the showcase's strategy-scorecard dataset (Advanced scenario 14), as
// `/showcase-datasets/strategy-scorecard` serves them: a tree of perspectives, objectives and KPIs, each with its
// weight, score and a year of history. The API stores them as plain JSON; a table parses them with this schema.

import { z } from "zod";

/** How a KPI is scored. */
export const StrategyScoringSchema = z.enum(["Linear", "Threshold", "Binary"]);

/** One node of the tree. `weight` is its share of its parent (of the whole, for a perspective), in whole percent. */
export const StrategyScorecardRowSchema = z.object({
  id: z.string(),
  parentId: z.string().nullable(),
  depth: z.int().min(0).max(2),
  kind: z.enum(["perspective", "objective", "kpi"]),
  name: z.string(),
  owner: z.string(),
  weight: z.int().min(1).max(100),
  score: z.number().min(0).max(100),
  status: z.enum(["on-track", "at-risk", "off-track"]),
  monthlyChange: z.number().min(-15).max(15),
  history: z.array(z.number().min(0).max(100)).length(12),
  scoring: StrategyScoringSchema.nullable(),
  offTrackKpis: z.int().min(0),
});
export type StrategyScorecardRow = z.output<typeof StrategyScorecardRowSchema>;
