// The rows of the showcase's stock-levels dataset (#51): the conditional-formatting recipe's stock items.

import { z } from "zod";

/** One item in stock, with the level it is reordered at and how many days the stock lasts. */
export const StockItemRowSchema = z.object({
  sku: z.string().min(1),
  name: z.string().min(1),
  onHand: z.int().nonnegative(),
  reorderPoint: z.int().nonnegative(),
  daysOfCover: z.number().nonnegative(),
});
export type StockItemRow = z.output<typeof StockItemRowSchema>;
