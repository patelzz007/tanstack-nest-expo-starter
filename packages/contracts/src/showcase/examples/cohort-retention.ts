// The rows of the showcase's cohort-retention dataset (#51): each month's signups and how many stayed active after.

import { z } from "zod";

/** One signup month. `active` holds the active members 1, 2, … months on; shorter for recent cohorts. */
export const CohortRowSchema = z.object({
  month: z.string().min(1),
  signups: z.int().nonnegative(),
  active: z.array(z.int().nonnegative()),
});
export type CohortRow = z.output<typeof CohortRowSchema>;
