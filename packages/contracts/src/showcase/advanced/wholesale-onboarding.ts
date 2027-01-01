// The rows of the showcase's wholesale-onboarding dataset (Advanced scenario 5), as
// `/showcase-datasets/wholesale-onboarding` serves them: one row per wholesale application, with its checks, the
// credit asked for, its doors and its history. The API stores them as plain JSON; a table parses them with this
// schema.

import { z } from "zod";

/** The public description's count of applications. */
export const WHOLESALE_APPLICATION_COUNT = 24;

export const WholesaleCheckSchema = z.enum(["yes", "no", "na"]);

export const WholesaleQueueSchema = z.enum(["New", "Credit check", "Awaiting documents", "Ready"]);

export const WholesaleDoorSchema = z.object({
  id: z.string(),
  name: z.string(),
  state: z.string(),
  monthlyVolume: z.int().min(0),
});

export const WholesaleHistorySchema = z.object({ at: z.int(), event: z.string() });

/** One application. Money is in sen; `submittedAt` is epoch ms. */
export const WholesaleApplicationRowSchema = z.object({
  id: z.string(),
  company: z.string(),
  contact: z.string(),
  channel: z.enum(["Retail chain", "Independent", "Online", "Hotel and cafe"]),
  queue: WholesaleQueueSchema,
  decision: z.enum(["pending", "approved", "hold", "declined"]),
  terms: z.enum(["COD", "Net 14", "Net 30", "Net 60"]),
  requestedCredit: z.int().min(0),
  creditLimit: z.int().min(0),
  riskScore: z.int().min(0).max(100),
  checks: z.object({
    registration: WholesaleCheckSchema,
    bankReference: WholesaleCheckSchema,
    tradeReference: WholesaleCheckSchema,
    halal: WholesaleCheckSchema,
  }),
  submittedAt: z.int(),
  doors: z.array(WholesaleDoorSchema).min(1).max(4),
  history: z.array(WholesaleHistorySchema).min(1),
});
export type WholesaleApplicationRow = z.output<typeof WholesaleApplicationRowSchema>;
