// The rows of the showcase's job-schedule dataset (Advanced scenario 22), as `/showcase-datasets/job-schedule` serves
// them: eight crews over four working weeks, each day with its jobs, deliveries, inspections and double bookings. The
// API stores them as plain JSON; a table parses them with this schema.

import { z } from "zod";

/** The schedule's 20 workdays, from Monday 30 November 2026. */
export const JOB_SCHEDULE_DAYS: readonly string[] = [
  "2026-11-30",
  "2026-12-01",
  "2026-12-02",
  "2026-12-03",
  "2026-12-04",
  "2026-12-07",
  "2026-12-08",
  "2026-12-09",
  "2026-12-10",
  "2026-12-11",
  "2026-12-14",
  "2026-12-15",
  "2026-12-16",
  "2026-12-17",
  "2026-12-18",
  "2026-12-21",
  "2026-12-22",
  "2026-12-23",
  "2026-12-24",
  "2026-12-25",
];

/** A crew's working day, in hours; more than this with two jobs is a double booking. */
export const JOB_DAY_HOURS = 8;

/** How many crews the schedule has. */
export const JOB_CREW_COUNT = 8;

/** One job in a day cell. */
export const JobScheduleJobSchema = z.object({ site: z.string(), hours: z.int().min(1).max(JOB_DAY_HOURS) });

/** One day of one crew. */
export const JobScheduleDaySchema = z.object({
  jobs: z.array(JobScheduleJobSchema).max(2),
  hours: z.int().min(0),
  delivery: z.boolean(),
  inspection: z.boolean(),
  doubleBooked: z.boolean(),
});
export type JobScheduleDay = z.output<typeof JobScheduleDaySchema>;

/** One crew's four weeks. */
export const JobScheduleRowSchema = z.object({
  id: z.string(),
  crew: z.string(),
  lead: z.string(),
  trade: z.string(),
  days: z.record(z.string(), JobScheduleDaySchema),
  totalHours: z.int().min(0),
  doubleBookings: z.int().min(0),
  lostDays: z.int().min(0),
});
export type JobScheduleRow = z.output<typeof JobScheduleRowSchema>;

/** Each workday's booked hours across `rows`. */
export function dailyLoadOf(rows: readonly JobScheduleRow[]): Record<string, number> {
  return Object.fromEntries(
    JOB_SCHEDULE_DAYS.map((day: string): [string, number] => [
      day,
      rows.reduce((sum: number, row: JobScheduleRow): number => sum + (row.days[day]?.hours ?? 0), 0),
    ]),
  );
}
