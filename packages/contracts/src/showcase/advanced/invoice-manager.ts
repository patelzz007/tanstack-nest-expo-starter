// The rows of the showcase's invoice-manager dataset (Advanced scenario 27), as `/showcase-datasets/invoice-manager`
// serves them: 120 invoices in five currencies (60 as `invoice-manager-60`), each with its balance in ringgit, its
// risk and its twelve-month timeline. The API stores them as plain JSON; a table parses them with this schema.

import { z } from "zod";

/** The latest timeline mark: 0 nothing, 1 open, 2 falls due, 3 expected to be paid. */
const TIMELINE_EXPECTED = 3;

/** One invoice. Instants are epoch ms; `amount` and `balance` are minor units of `currency`; `balanceMyr` is sen. */
export const InvoiceRowSchema = z.object({
  id: z.string(),
  customer: z.string(),
  currency: z.enum(["MYR", "SGD", "USD", "JPY", "BHD"]),
  amount: z.int().positive(),
  balance: z.int().min(0),
  balanceMyr: z.int().min(0),
  issuedAt: z.int(),
  dueAt: z.int(),
  expectedPayAt: z.int(),
  expectedDaysLate: z.int(),
  risk: z.enum(["low", "medium", "high"]),
  nextStep: z.enum(["Awaiting payment", "Send reminder", "Call customer", "Agree a plan", "Escalate"]),
  timeline: z.array(z.int().min(0).max(TIMELINE_EXPECTED)).length(12),
});
export type InvoiceRow = z.output<typeof InvoiceRowSchema>;
