// The rows of the showcase's risk-register dataset (extra scenario E9), as `/showcase-datasets/risk-register` serves
// them: risks scored by likelihood and impact, each from 1 to 5.

import { z } from "zod";

const RatingSchema = z.int().min(1).max(5);

/** One risk. */
export const RiskRowSchema = z.object({
  id: z.string(),
  title: z.string(),
  category: z.string(),
  owner: z.string(),
  likelihood: RatingSchema,
  impact: RatingSchema,
  score: z.int().min(1).max(25),
  band: z.enum(["high", "medium", "low"]),
  residualScore: z.int().min(1).max(25),
  status: z.enum(["open", "mitigating", "accepted", "closed"]),
  reviewDue: z.iso.date(),
});
export type RiskRow = z.output<typeof RiskRowSchema>;
