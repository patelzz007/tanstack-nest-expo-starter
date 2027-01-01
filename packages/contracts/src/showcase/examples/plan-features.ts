// The rows of the showcase's plan-features dataset (#51): the comparison recipe's features, with what each plan offers.

import { z } from "zod";

/** The plans the comparison sets side by side. */
export const ComparisonPlanSchema = z.enum(["starter", "team", "business", "enterprise"]);
export type ComparisonPlan = z.output<typeof ComparisonPlanSchema>;

/** One feature: whether each plan includes it, or how much of it (`"20"`, `"Unlimited"`). */
export const PlanFeatureRowSchema = z.object({
  id: z.string().min(1),
  feature: z.string().min(1),
  plans: z.record(ComparisonPlanSchema, z.union([z.boolean(), z.string()])),
});
export type PlanFeatureRow = z.output<typeof PlanFeatureRowSchema>;
