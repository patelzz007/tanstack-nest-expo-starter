// The rows of the showcase's subscription-management dataset (extra scenario E12), as
// `/showcase-datasets/subscription-management` serves them: subscriptions by plan and billing. Money is in sen.

import { z } from "zod";

/** One subscription. `mrrChange` is the change in monthly revenue, in percent. */
export const SubscriptionRowSchema = z.object({
  id: z.string(),
  customer: z.string(),
  plan: z.enum(["Starter", "Growth", "Scale", "Enterprise"]),
  billing: z.enum(["monthly", "annual"]),
  status: z.enum(["active", "trialing", "past-due", "cancelled"]),
  seats: z.int().min(1),
  mrr: z.int().min(0),
  mrrChange: z.number(),
  owner: z.string(),
  startedOn: z.iso.date(),
  renewsOn: z.iso.date(),
});
export type SubscriptionRow = z.output<typeof SubscriptionRowSchema>;
