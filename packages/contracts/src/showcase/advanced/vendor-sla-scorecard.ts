// The rows of the showcase's vendor-sla-scorecard dataset (Advanced scenario 30), as
// `/showcase-datasets/vendor-sla-scorecard` serves them: one row per SLA at each of a logistics vendor's sites, with
// twelve months of attainment and the credit its shortfall earns. The API stores them as plain JSON; a table parses
// them with this schema.

import { z } from "zod";

/** The share of the monthly fee credited per percentage point of shortfall. */
export const VENDOR_CREDIT_PER_POINT = 0.02;

/** The cap on a year's credit, as a share of the fee. */
export const VENDOR_CREDIT_CAP = 0.1;

/** The SLA areas. */
export const VendorSlaAreaSchema = z.enum(["Receiving", "Storage", "Picking", "Dispatch", "Returns"]);
export type VendorSlaArea = z.output<typeof VendorSlaAreaSchema>;

/** One SLA at one site. Attainment and targets are percentages; money is in sen. */
export const VendorSlaRowSchema = z.object({
  id: z.string(),
  site: z.string(),
  vendor: z.string(),
  area: VendorSlaAreaSchema,
  sla: z.string(),
  target: z.number(),
  attainment: z.array(z.number().min(0).max(100)).length(12),
  gaps: z.array(z.number()).length(12),
  latest: z.number().min(0).max(100),
  gapToTarget: z.number(),
  monthsMissed: z.int().min(0).max(12),
  monthlyFee: z.int().positive(),
  creditUncapped: z.int().min(0),
  creditCap: z.int().min(0),
  credit: z.int().min(0),
  claimsOpen: z.int().min(0),
  status: z.enum(["compliant", "watch", "cure notice"]),
});
export type VendorSlaRow = z.output<typeof VendorSlaRowSchema>;
