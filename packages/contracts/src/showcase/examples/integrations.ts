// The rows of the showcase's integrations dataset (#51): the animated-icons recipe's connected services.

import { z } from "zod";

/** One integration, with how many events it has passed on and when it last synced, in words. */
export const IntegrationRowSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  events: z.int().nonnegative(),
  lastSync: z.string().min(1),
});
export type IntegrationRow = z.output<typeof IntegrationRowSchema>;
