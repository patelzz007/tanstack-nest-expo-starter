import { z } from "zod";

export const HealthSchema = z.object({
  status: z.literal("ok"),
  uptime: z.number().nonnegative(),
  /** When the API answered, in epoch milliseconds. */
  timestamp: z.number().int().nonnegative(),
});
export type Health = z.infer<typeof HealthSchema>;
