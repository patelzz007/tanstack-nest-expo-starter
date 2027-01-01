// The rows of the showcase's service-visit-planner dataset (Advanced scenario 9), as
// `/showcase-datasets/service-visit-planner` serves them: one row per serviced site, with each day's visit over three
// weeks and its coverage. The API stores them as plain JSON; a table parses them with this schema.

import { z } from "zod";

import { showcaseDays } from "./showcase-calendar.js";

/** The public description's count of sites and days. */
export const SERVICE_VISIT_SITE_COUNT = 18;

/** The matrix's days: 2026-12-11 to 2026-12-31. */
export const SERVICE_VISIT_DAYS: readonly string[] = showcaseDays("2026-12-11", 21);

/** The planner's "today": days before it are history, days from it are the plan. */
export const SERVICE_VISIT_TODAY = "2026-12-21";

export const ServiceVisitStateSchema = z.enum(["none", "completed", "missed", "booked", "unbooked"]);

/** One site. `visits` maps each day of the matrix to that day's state. */
export const ServiceVisitRowSchema = z.object({
  id: z.string(),
  site: z.string(),
  state: z.string(),
  town: z.string(),
  technician: z.string(),
  visitsDue: z.int().min(1),
  visits: z.record(z.iso.date(), ServiceVisitStateSchema),
  coverage: z.number().min(0).max(100),
  history: z.array(z.object({ date: z.iso.date(), outcome: z.enum(["completed", "missed"]) })).length(3),
});
export type ServiceVisitRow = z.output<typeof ServiceVisitRowSchema>;
