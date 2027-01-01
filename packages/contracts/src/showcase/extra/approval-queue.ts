// The rows of the showcase's approval-queue dataset (extra scenario E8), as `/showcase-datasets/approval-queue` serves
// them: requests waiting for, or past, a decision. Money is in sen; instants are epoch ms.

import { z } from "zod";

/** One request. `amount` is `null` for a request that asks for no money. */
export const ApprovalRequestSchema = z.object({
  id: z.string(),
  type: z.enum(["expense", "purchase", "refund", "leave", "access"]),
  title: z.string(),
  requester: z.string(),
  approver: z.string(),
  status: z.enum(["pending", "approved", "rejected", "escalated"]),
  priority: z.enum(["Low", "Normal", "Urgent"]),
  amount: z.int().min(0).nullable(),
  submittedAt: z.int(),
  ageDays: z.int().min(0),
  dueOn: z.iso.date(),
});
export type ApprovalRequest = z.output<typeof ApprovalRequestSchema>;
