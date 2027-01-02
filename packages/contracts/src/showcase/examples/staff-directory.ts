// The rows of the showcase's staff-directory dataset (#51): the people the filter-bar example (filters 7) narrows.

import { z } from "zod";

/**
 * One member of staff. `flag` is the two-letter code of the country in `location`, for its flag. Each `…Rank` is where
 * the value sits on its ladder (low to urgent, active to suspended, online to offline), so the API sorts by the ladder.
 */
export const StaffMemberRowSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  email: z.string().min(1),
  role: z.string().min(1),
  priority: z.string().min(1),
  status: z.string().min(1),
  availability: z.string().min(1),
  location: z.string().min(1),
  flag: z.string().length(2),
  priorityRank: z.int().min(-1),
  statusRank: z.int().min(-1),
  availabilityRank: z.int().min(-1),
});
export type StaffMemberRow = z.output<typeof StaffMemberRowSchema>;
