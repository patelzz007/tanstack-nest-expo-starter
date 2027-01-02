// The rows of the showcase's service-visit-planner dataset (Advanced scenario 9), as
// `/showcase-datasets/service-visit-planner` serves them: one row per serviced site, with each day's visit over three
// weeks, its coverage and its counts of visits still to book and missed. Each day's visit is a field of its own
// (`visit-2026-12-21`), so the API counts and sorts by it, and a booking (`POST .../visits/book`) works the coverage
// and counts out again there; the schema reads the days back into `visits`, by day.

import { z } from "zod";

import { showcaseDays } from "./showcase-calendar.js";
import { flatField, flatMap } from "./showcase-flat-fields.js";

/** The public description's count of sites and days. */
export const SERVICE_VISIT_SITE_COUNT = 18;

/** The matrix's days: 2026-12-11 to 2026-12-31. */
export const SERVICE_VISIT_DAYS: readonly string[] = showcaseDays("2026-12-11", 21);

/** The planner's "today": days before it are history, days from it are the plan. */
export const SERVICE_VISIT_TODAY = "2026-12-21";

export const ServiceVisitStateSchema = z.enum(["none", "completed", "missed", "booked", "unbooked"]);

/** The field of a day's visit: `visit-2026-12-21`. */
export function serviceVisitField(day: string): string {
  return flatField("visit", day);
}

/**
 * One site, as a table holds it: `visits` maps each day of the matrix to that day's state; `unbooked` and `missed`
 * count the visits in those states. A record already read, such as a side sheet's row, is checked with it.
 */
export const ServiceVisitRecordSchema = z.object({
  id: z.string(),
  site: z.string(),
  state: z.string(),
  town: z.string(),
  technician: z.string(),
  visitsDue: z.int().min(1),
  visits: z.record(z.iso.date(), ServiceVisitStateSchema),
  coverage: z.number().min(0).max(100),
  unbooked: z.int().min(0),
  missed: z.int().min(0),
  history: z.array(z.object({ date: z.iso.date(), outcome: z.enum(["completed", "missed"]) })).length(3),
});
export type ServiceVisitRow = z.output<typeof ServiceVisitRecordSchema>;

/** One site as the API serves it, a field per day's visit, read into a `ServiceVisitRow`. */
export const ServiceVisitRowSchema = ServiceVisitRecordSchema.omit({ visits: true })
  .catchall(z.json())
  .transform((row, context): ServiceVisitRow => ({
    id: row.id,
    site: row.site,
    state: row.state,
    town: row.town,
    technician: row.technician,
    visitsDue: row.visitsDue,
    visits: flatMap(row, "visit", SERVICE_VISIT_DAYS, ServiceVisitStateSchema, context),
    coverage: row.coverage,
    unbooked: row.unbooked,
    missed: row.missed,
    history: row.history,
  }));
