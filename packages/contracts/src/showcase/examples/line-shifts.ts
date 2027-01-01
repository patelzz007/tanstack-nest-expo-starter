// The rows of the showcase's line-shifts dataset (#51): the production recipe's lines in this shift.

import { z } from "zod";

/** One production line's shift. `yield` is the share of units that passed inspection, from 0 to 1. */
export const LineShiftRowSchema = z.object({
  line: z.string().min(1),
  product: z.string().min(1),
  target: z.int().nonnegative(),
  produced: z.int().nonnegative(),
  producedLastShift: z.int().nonnegative(),
  yield: z.number().min(0).max(1),
});
export type LineShiftRow = z.output<typeof LineShiftRowSchema>;
