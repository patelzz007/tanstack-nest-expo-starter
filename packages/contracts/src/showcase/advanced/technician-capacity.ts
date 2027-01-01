// The rows of the showcase's technician-capacity dataset (Advanced scenario 10), as
// `/showcase-datasets/technician-capacity` serves them: one row per technician, with each December day's booked hours
// and state. A day's hours are a field of their own (`hours-2026-12-01`), so the API sorts a day and sums its load;
// the schema reads them back into `hours`, by day.

import { z } from "zod";

import { showcaseDays } from "./showcase-calendar.js";
import { flatField, flatMap } from "./showcase-flat-fields.js";

/** The days of the matrix: December 2026. */
export const TECHNICIAN_CAPACITY_DAYS: readonly string[] = showcaseDays("2026-12-01", 31);

/** The public holidays in those days. */
export const TECHNICIAN_CAPACITY_HOLIDAYS: ReadonlySet<string> = new Set(["2026-12-25"]);

/** Hours in a normal working day; more is overtime. */
export const TECHNICIAN_WORKDAY_HOURS = 8;

/** The field of a day's booked hours: `hours-2026-12-01`. */
export function technicianHoursField(day: string): string {
  return flatField("hours", day);
}

export const TechnicianSkillSchema = z.enum(["HVAC", "Electrical", "Plumbing", "Lifts", "Fire safety"]);

export const TechnicianDayStateSchema = z.enum(["booked", "available", "overtime", "off", "holiday"]);

/** The hours one day can hold. */
const DayHoursSchema = z.int().min(0).max(12);

/**
 * One technician, as a table holds it: `hours` and `dayStates` map each day to its booked hours and its state. A
 * record already read, such as a side sheet's row, is checked with it.
 */
export const TechnicianCapacityRecordSchema = z.object({
  id: z.string(),
  name: z.string(),
  skill: TechnicianSkillSchema,
  base: z.string(),
  hours: z.record(z.iso.date(), DayHoursSchema),
  dayStates: z.record(z.iso.date(), TechnicianDayStateSchema),
  bookedHours: z.int().min(0),
  capacityHours: z.int().min(0),
  utilisation: z.number().min(0),
});
export type TechnicianCapacityRow = z.output<typeof TechnicianCapacityRecordSchema>;

/**
 * One technician as the API serves it: a field per day of booked hours, read into a `TechnicianCapacityRow`. The day
 * states are only drawn, so they stay one field.
 */
export const TechnicianCapacityRowSchema = TechnicianCapacityRecordSchema.omit({ hours: true })
  .catchall(z.json())
  .transform((row, context): TechnicianCapacityRow => ({
    id: row.id,
    name: row.name,
    skill: row.skill,
    base: row.base,
    hours: flatMap(row, "hours", TECHNICIAN_CAPACITY_DAYS, DayHoursSchema, context),
    dayStates: row.dayStates,
    bookedHours: row.bookedHours,
    capacityHours: row.capacityHours,
    utilisation: row.utilisation,
  }));
