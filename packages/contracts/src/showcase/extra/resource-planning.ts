// The rows of the showcase's resource-planning dataset (extra scenario E6), as `/showcase-datasets/resource-planning`
// serves them: people with the hours they are booked for in each of twelve weeks.

import { z } from "zod";

/** The week columns: the Monday of each of 12 weeks from 5 October 2026, as calendar days. */
export const RESOURCE_PLANNING_WEEKS: readonly string[] = Array.from({ length: 12 }, (_, index): string =>
  new Date(Date.UTC(2026, 9, 5 + index * 7)).toISOString().slice(0, 10),
);

/** One person. Hours are whole hours a week; `allocation` maps a week's Monday to its hours. */
export const ResourceRowSchema = z.object({
  id: z.string(),
  name: z.string(),
  role: z.string(),
  team: z.string(),
  capacityHours: z.int().positive(),
  allocation: z.record(z.string(), z.int().min(0)),
  allocatedHours: z.int().min(0),
  totalCapacityHours: z.int().positive(),
  utilisation: z.number().min(0),
  overAllocatedWeeks: z.int().min(0),
  projects: z.array(z.string()).min(1),
});
export type ResourceRow = z.output<typeof ResourceRowSchema>;
