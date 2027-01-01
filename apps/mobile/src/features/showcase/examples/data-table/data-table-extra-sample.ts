// The row shapes of the phone's versions of three business scenarios (issue #51, PRESETS.md "Mobile showcase"): E1
// customer management, E8 approval queue and E10 compliance tracker, and how their money, days and instants read.
// The rows themselves live in the API (`mobile-customers`, `mobile-approvals`, `mobile-controls`): seeded once,
// never real people (answer 25), with "now" fixed at 1 January 2027 00:00 in Kuala Lumpur. The API sorts, filters,
// searches and pages them; each example reads a page through these schemas.

import {
  CurrencyFormatSpecSchema,
  formatCurrencyValue,
  formatInstantValue,
  formatLocalDateValue,
  formatResultText,
  resolveDisplayRegion,
} from "@repo/ui-kit-logic";
import { z } from "zod";

/** The demos' "now": 2027-01-01 00:00 in Kuala Lumpur (UTC+8), as the admin showcase's sample data has it. */
export const EXTRA_AS_OF_MS = Date.UTC(2026, 11, 31, 16, 0);
/** The demos' locale and currency (answer 27). */
export const EXTRA_LOCALE = "en-MY";
export const EXTRA_CURRENCY = "MYR";

/** One customer (the admin showcase's `CustomerRow`). Money is in sen. */
export const ExtraCustomerSchema = z.object({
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

/** One customer. */
export type ExtraCustomer = z.output<typeof ExtraCustomerSchema>;

/** One request (the admin showcase's `ApprovalRequest`). `amount` is in sen, or null when it asks for no money. */
export const ExtraApprovalSchema = z.object({
  id: z.string(),
  type: z.enum(["expense", "purchase", "refund", "leave", "access"]),
  title: z.string(),
  requester: z.string(),
  approver: z.string(),
  status: z.enum(["pending", "approved", "rejected", "escalated"]),
  priority: z.enum(["Low", "Normal", "Urgent"]),
  amount: z.int().min(0).nullable(),
  submittedAt: z.int().max(EXTRA_AS_OF_MS),
  ageDays: z.int().min(0),
  dueOn: z.iso.date(),
});

/** One request. */
export type ExtraApproval = z.output<typeof ExtraApprovalSchema>;

/** One control (the admin showcase's `ComplianceControl`). `evidenceProgress` is in percent. */
export const ExtraControlSchema = z.object({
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
  lastReviewedAt: z.int().max(EXTRA_AS_OF_MS),
});

/** One control. */
export type ExtraControl = z.output<typeof ExtraControlSchema>;

const MONEY = CurrencyFormatSpecSchema.parse({});

/** Sen as ringgit in the demos' locale: `RM 1,234.50`. */
export function extraMoneyText(sen: number | null): string {
  return formatResultText(formatCurrencyValue(sen, EXTRA_CURRENCY, MONEY, EXTRA_LOCALE), "—");
}

/** A calendar day (`YYYY-MM-DD`) as the demos' locale writes it, the same in every zone. */
export function extraDateText(date: string): string {
  return formatResultText(formatLocalDateValue(date, "date", EXTRA_LOCALE), "—");
}

/** An instant as a date on the wall clock of `timeZone` (the phone's own zone). */
export function extraInstantText(epochMs: number, timeZone: string): string {
  const region = resolveDisplayRegion({ locale: EXTRA_LOCALE, viewerTimeZone: timeZone });
  return formatResultText(formatInstantValue(epochMs, "date", region), "—");
}
