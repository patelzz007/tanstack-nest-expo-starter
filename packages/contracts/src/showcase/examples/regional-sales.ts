// The rows of the showcase's regional-sales dataset (#51): order lines by region and quarter, the pivot example's rows.

import { z } from "zod";

/** One order line: where it was sold, in which quarter, and for how much, in whole sen (minor units of MYR). */
export const RegionalSaleRowSchema = z.object({
  id: z.string().min(1),
  region: z.string().min(1),
  quarter: z.string().min(1),
  amount: z.int(),
});
export type RegionalSaleRow = z.output<typeof RegionalSaleRowSchema>;
