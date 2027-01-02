// The rows of the showcase's order-heatmap dataset (#51): orders per hour of the day, Monday to Sunday.

import { z } from "zod";

/** One hour of the day (`"08:00"`) and its orders on each day of the week, Monday first. */
export const OrderHourRowSchema = z.object({
  hour: z.string().min(1),
  days: z.array(z.int().nonnegative()),
});
export type OrderHourRow = z.output<typeof OrderHourRowSchema>;
