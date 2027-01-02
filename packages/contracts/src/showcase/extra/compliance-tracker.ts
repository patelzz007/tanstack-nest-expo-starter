// The rows of the showcase's compliance-tracker dataset (extra scenario E10), as
// `/showcase-datasets/compliance-tracker` serves them: controls with their deadlines and evidence.

import { z } from "zod";

/** One control. `lastReviewedAt` is epoch ms. */
export const ComplianceControlSchema = z.object({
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
  lastReviewedAt: z.int(),
});
export type ComplianceControl = z.output<typeof ComplianceControlSchema>;
