// The rows of the showcase's supplier-quality-board dataset (Advanced scenario 18), as
// `/showcase-datasets/supplier-quality-board` serves them: one row per supplier, with every inspected lot's score on
// one shared 0–100 axis. The API stores them as plain JSON; a table parses them with this schema.

import { z } from "zod";

/** The categories a supplier falls in, in alphabetical order. */
export const SUPPLIER_CATEGORIES = ["Electronics", "Fabrics", "Fasteners", "Labels", "Packaging", "Resins"];

/** The score from which a lot is accepted, on the shared axis. */
export const SUPPLIER_ACCEPT_SCORE = 70;

/** The shared axis of the lots' column. */
export const SUPPLIER_SCORE_AXIS = { min: 0, max: 100 };

/** One supplier. Money is in sen. */
export const SupplierQualityRowSchema = z.object({
  id: z.string(),
  supplier: z.string(),
  category: z.string(),
  country: z.string(),
  lotsInspected: z.int().positive(),
  lotScores: z.array(z.number().min(0).max(100)).min(1),
  acceptRate: z.number().min(0).max(100),
  acceptRateTrend: z.array(z.number().min(0).max(100)).length(12),
  defectPpm: z.int().min(0),
  spend: z.int().min(0),
  spendTrend: z.array(z.int().min(0)).length(12),
});
export type SupplierQualityRow = z.output<typeof SupplierQualityRowSchema>;
