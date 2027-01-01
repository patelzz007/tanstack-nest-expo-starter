// The rows of the showcase's observations datasets (#51), `observations-operations` and `observations-finance`: the
// anomaly recipe's measured series, each with the range it was expected to fall in.

import { z } from "zod";

/** One series' latest reading and the range it was expected in. */
export const ObservationRowSchema = z.object({
  id: z.string().min(1),
  series: z.string().min(1),
  expectedLow: z.number(),
  expectedHigh: z.number(),
  observed: z.number(),
});
export type ObservationRow = z.output<typeof ObservationRowSchema>;
