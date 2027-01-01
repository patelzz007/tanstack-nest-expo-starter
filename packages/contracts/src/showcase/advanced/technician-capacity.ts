// The rows of the showcase's technician-capacity dataset (Advanced scenario 10), as
// `/showcase-datasets/technician-capacity` serves them: one row per technician, with each December day's booked hours
// and state. The API stores them as plain JSON; a table parses them with this schema.

import { z } from "zod";

import { showcaseDays } from "./showcase-calendar.js";

/** The days of the matrix: December 2026. */
export const TECHNICIAN_CAPACITY_DAYS: readonly string[] = showcaseDays("2026-12-01", 31);

/** The public holidays in those days. */
export const TECHNICIAN_CAPACITY_HOLIDAYS: ReadonlySet<string> = new Set(["2026-12-25"]);

/** Hours in a normal working day; more is overtime. */
export const TECHNICIAN_WORKDAY_HOURS = 8;

export const TechnicianDayStateSchema = z.enum(["booked", "available", "overtime", "off", "holiday"]);

/** One technician. `hours` and `dayStates` map each day to its booked hours and its state. */
export const TechnicianCapacityRowSchema = z.object({
  id: z.string(),
  name: z.string(),
  skill: z.enum(["HVAC", "Electrical", "Plumbing", "Lifts", "Fire safety"]),
  base: z.string(),
  hours: z.record(z.iso.date(), z.int().min(0).max(12)),
  dayStates: z.record(z.iso.date(), TechnicianDayStateSchema),
  bookedHours: z.int().min(0),
  capacityHours: z.int().min(0),
  utilisation: z.number().min(0),
});
export type TechnicianCapacityRow = z.output<typeof TechnicianCapacityRowSchema>;
