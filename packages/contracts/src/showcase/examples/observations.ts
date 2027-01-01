// The rows of the showcase's observations datasets (#51), `observations-operations` and `observations-finance`: the
// anomaly recipe's measured series, each with the range it was expected to fall in.

import { z } from "zod";

/**
 * One series' latest reading and the range it was expected in. `deviation` is how far outside that range the reading
 * is, as a multiple of the range's width (0 inside it), kept with the row so the API sorts by it.
 */
export const ObservationRowSchema = z.object({
  id: z.string().min(1),
  series: z.string().min(1),
  expectedLow: z.number(),
  expectedHigh: z.number(),
  observed: z.number(),
  deviation: z.number().nonnegative(),
});
export type ObservationRow = z.output<typeof ObservationRowSchema>;
