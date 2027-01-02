// The rows of the showcase's scale-up-index dataset (Advanced scenario 20), as `/showcase-datasets/scale-up-index`
// serves them: 12 of Malaysia's states and territories ranked by an invented scale-up score. The API stores them as
// plain JSON; a table parses them with this schema.

import { z } from "zod";

/** A check cell's three answers. */
export const ScaleUpCheckSchema = z.enum(["yes", "no", "na"]);
export type ScaleUpCheck = z.output<typeof ScaleUpCheckSchema>;

/** The questions of the check columns. */
export const SCALE_UP_CHECKS: readonly { readonly id: string; readonly label: string }[] = [
  { id: "accelerator", label: "Accelerator" },
  { id: "ventureFund", label: "State venture fund" },
  { id: "talentPass", label: "Talent pass" },
  { id: "innovationZone", label: "Innovation zone" },
];

/** One ranked state. Money is in sen. */
export const ScaleUpRowSchema = z.object({
  id: z.string(),
  state: z.string(),
  code: z.string(),
  region: z.string(),
  rank: z.int().min(1),
  rankChange: z.int().min(-3).max(3),
  medal: z.enum(["gold", "silver", "bronze", "none"]),
  score: z.number().min(0).max(100),
  scaleUps: z.int().min(0),
  fundingRaised: z.int().min(0),
  checks: z.record(z.string(), ScaleUpCheckSchema),
});
export type ScaleUpRow = z.output<typeof ScaleUpRowSchema>;
