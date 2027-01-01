// The rows of the showcase's pricing-changes dataset (#51), as `/showcase-datasets/pricing-changes` serves them: the
// proposed changes to a pricing configuration that the change review recipe approves or rejects. Only the decision
// may change.

import { z } from "zod";

/** What a change does to its key. */
export const PricingChangeKindSchema = z.enum(["added", "changed", "removed"]);
export type PricingChangeKind = z.output<typeof PricingChangeKindSchema>;

/** Where the review of a change stands. */
export const PricingDecisionSchema = z.enum(["pending", "approved", "rejected"]);
export type PricingDecision = z.output<typeof PricingDecisionSchema>;

/** One proposed change, waiting for review or decided. */
export const PricingChangeRowSchema = z.object({
  id: z.string().min(1),
  key: z.string().min(1),
  kind: PricingChangeKindSchema,
  /** The value before the change; `null` for an added key. */
  before: z.string().nullable(),
  /** The value after the change; `null` for a removed key. */
  after: z.string().nullable(),
  author: z.string().min(1),
  decision: PricingDecisionSchema,
});
export type PricingChangeRow = z.output<typeof PricingChangeRowSchema>;
