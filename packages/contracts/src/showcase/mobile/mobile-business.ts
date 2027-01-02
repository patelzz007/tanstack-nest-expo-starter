// The rows of the phone's versions of three business scenarios (#51, PRESETS.md "Mobile showcase"): E1 customer
// management (`mobile-customers`), E8 approval queue (`mobile-approvals`) and E10 compliance tracker
// (`mobile-controls`). Seeded once, never real people, with "now" fixed at 1 January 2027 00:00 in Kuala Lumpur.

import { z } from "zod";

/** The demos' "now": 2027-01-01 00:00 in Kuala Lumpur (UTC+8). No row was submitted or reviewed after it. */
export const MOBILE_AS_OF_MS = Date.UTC(2026, 11, 31, 16, 0);

/** One customer (the admin showcase's customer row). Money is in sen. */
export const MobileCustomerRowSchema = z.object({
  id: z.string(),
  name: z.string(),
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
export type MobileCustomerRow = z.output<typeof MobileCustomerRowSchema>;

/** One request (the admin showcase's approval request). `amount` is in sen, or null when it asks for no money. */
export const MobileApprovalRowSchema = z.object({
  id: z.string(),
  type: z.enum(["expense", "purchase", "refund", "leave", "access"]),
  title: z.string(),
  requester: z.string(),
  approver: z.string(),
  status: z.enum(["pending", "approved", "rejected", "escalated"]),
  priority: z.enum(["Low", "Normal", "Urgent"]),
  amount: z.int().min(0).nullable(),
  submittedAt: z.int().max(MOBILE_AS_OF_MS),
  ageDays: z.int().min(0),
  dueOn: z.iso.date(),
});
export type MobileApprovalRow = z.output<typeof MobileApprovalRowSchema>;

/** One control (the admin showcase's compliance control). `evidenceProgress` is in percent. */
export const MobileControlRowSchema = z.object({
  id: z.string(),
  framework: z.string(),
  control: z.string(),
  owner: z.string(),
  deadline: z.iso.date(),
  status: z.enum(["complete", "in-progress", "not-started"]),
  overdue: z.boolean(),
  evidenceCount: z.int().min(0),
  evidenceRequired: z.int().min(1),
  evidenceProgress: z.number().min(0).max(100),
  evidenceUrl: z.url(),
  lastReviewedAt: z.int().max(MOBILE_AS_OF_MS),
});
export type MobileControlRow = z.output<typeof MobileControlRowSchema>;
