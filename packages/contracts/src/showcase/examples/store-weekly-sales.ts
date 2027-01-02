// The rows of the showcase's store-weekly-sales dataset (#51): forty stores, each with its sales for the 52 weeks of a
// year, the wide table of the two-way virtualisation example.

import { z } from "zod";

/** One store's sales for a year, week by week, in whole units. */
export const StoreWeeklySalesRowSchema = z.object({
  id: z.string().min(1),
  store: z.string().min(1),
  weeks: z.array(z.int().nonnegative()),
});
export type StoreWeeklySalesRow = z.output<typeof StoreWeeklySalesRowSchema>;
