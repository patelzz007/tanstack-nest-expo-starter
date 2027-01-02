// The rows of the showcase's customer-management dataset (extra scenario E1), as
// `/showcase-datasets/customer-management` serves them: customers of a CRM list. Money is in sen; instants are epoch ms.

import { z } from "zod";

/** One customer. */
export const CustomerRowSchema = z.object({
  id: z.string(),
  name: z.string(),
  initials: z.string().length(2),
  email: z.email(),
  company: z.string(),
  state: z.string(),
  segment: z.enum(["Enterprise", "SME", "Consumer", "Partner"]),
  tier: z.enum(["Gold", "Silver", "Bronze"]),
  status: z.enum(["active", "at-risk", "churned"]),
  accountManager: z.string(),
  orders: z.int().min(1),
  lifetimeValue: z.int().min(0),
  lastOrderAt: z.int(),
  signedUpOn: z.iso.date(),
});
export type CustomerRow = z.output<typeof CustomerRowSchema>;
