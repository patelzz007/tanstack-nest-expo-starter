// Scenario 10, Technician Capacity: technicians by the days of December 2026. Each day is booked, available, overtime,
// off or a holiday, and carries its booked hours, which tint the cell and add up to the daily load row. Weekends are
// off and Christmas Day (a public holiday in Malaysia) is a holiday for everyone; the rest is drawn.

import { z } from "zod";

import { defineSampleDataset, type SampleKpiInput } from "../toolkit/sample-dataset";
import { sampleTeam } from "../toolkit/sample-names";
import { MALAYSIAN_STATES } from "../toolkit/sample-places";
import type { SampleRandom } from "../toolkit/sample-random";
import { isWeekend, localDates } from "../toolkit/sample-time";
import { percentOf } from "../toolkit/sample-values";

/** The days of the matrix: December 2026. */
export const TECHNICIAN_CAPACITY_DAYS: readonly string[] = localDates("2026-12-01", 31);
/** The public holidays in those days. */
export const TECHNICIAN_CAPACITY_HOLIDAYS: ReadonlySet<string> = new Set(["2026-12-25"]);
/** Hours in a normal working day; more is overtime. */
export const TECHNICIAN_WORKDAY_HOURS = 8;

const DayStateSchema = z.enum(["booked", "available", "overtime", "off", "holiday"]);
type DayState = z.output<typeof DayStateSchema>;

/** One technician. `hours` and `dayStates` map each day to its booked hours and its state. */
export const TechnicianCapacityRowSchema = z.object({
  id: z.string(),
  name: z.string(),
  skill: z.enum(["HVAC", "Electrical", "Plumbing", "Lifts", "Fire safety"]),
  base: z.string(),
  hours: z.record(z.iso.date(), z.int().min(0).max(12)),
  dayStates: z.record(z.iso.date(), DayStateSchema),
  bookedHours: z.int().min(0),
  capacityHours: z.int().min(0),
  utilisation: z.number().min(0),
});

/** One technician. */
export type TechnicianCapacityRow = z.output<typeof TechnicianCapacityRowSchema>;

/** One day of one technician. */
interface TechnicianDay {
  readonly state: DayState;
  readonly hours: number;
}

/** One day of one technician: its state and booked hours. */
function dayOf(random: SampleRandom, day: string): TechnicianDay {
  if (TECHNICIAN_CAPACITY_HOLIDAYS.has(day)) {
    return { state: "holiday", hours: 0 };
  }
  if (isWeekend(day) || random.chance(0.06)) {
    return { state: "off", hours: 0 };
  }
  const hours = random.weighted<number>([
    { value: 0, weight: 2 },
    { value: 4, weight: 3 },
    { value: 6, weight: 3 },
    { value: 8, weight: 4 },
    { value: 10, weight: 2 },
  ]);
  if (hours === 0) {
    return { state: "available", hours };
  }
  return { state: hours > TECHNICIAN_WORKDAY_HOURS ? "overtime" : "booked", hours };
}

/** The technicians. */
function generate(random: SampleRandom, size: number): TechnicianCapacityRow[] {
  const people = sampleTeam(random.fork("technicians"), size);
  return people.slice(0, size).map((person, index): TechnicianCapacityRow => {
    const days = TECHNICIAN_CAPACITY_DAYS.map((day): [string, TechnicianDay] => [day, dayOf(random, day)]);
    const bookedHours = days.reduce((sum, [, day]): number => sum + day.hours, 0);
    const workdays = days.filter(([, day]): boolean => day.state !== "off" && day.state !== "holiday").length;
    const capacityHours = workdays * TECHNICIAN_WORKDAY_HOURS;
    return {
      id: `TECH-${String(index + 1).padStart(3, "0")}`,
      name: person.fullName,
      skill: random.pick(TechnicianCapacityRowSchema.shape.skill.options),
      base: random.pick(MALAYSIAN_STATES).name,
      hours: Object.fromEntries(days.map(([day, value]): [string, number] => [day, value.hours])),
      dayStates: Object.fromEntries(days.map(([day, value]): [string, DayState] => [day, value.state])),
      bookedHours,
      capacityHours,
      utilisation: percentOf(bookedHours, capacityHours),
    };
  });
}

/** The month's booked hours, the capacity, and how much of it is used. */
function kpis(rows: readonly TechnicianCapacityRow[]): SampleKpiInput[] {
  const booked = rows.reduce((sum, row): number => sum + row.bookedHours, 0);
  const capacity = rows.reduce((sum, row): number => sum + row.capacityHours, 0);
  return [
    {
      id: "booked",
      label: "Booked hours",
      format: { type: "number" },
      value: { current: booked },
      source: { columnId: "bookedHours", aggregation: "sum" },
    },
    {
      id: "capacity",
      label: "Capacity hours",
      format: { type: "number" },
      value: { current: capacity, polarity: "neutral" },
      source: { columnId: "capacityHours", aggregation: "sum" },
    },
    {
      id: "utilisation",
      label: "Utilisation",
      format: { type: "percentage" },
      value: { current: percentOf(booked, capacity), target: 85 },
    },
  ];
}

/** Scenario 10's dataset. */
export const technicianCapacityDataset = defineSampleDataset<TechnicianCapacityRow>({
  scenario: {
    id: "technician-capacity",
    number: "10",
    title: "Technician Capacity",
    catalogue: "advanced",
    entry: "DataTable",
    preset: "matrix",
  },
  mode: "eager",
  rowSchema: TechnicianCapacityRowSchema,
  rowId: (row): string => row.id,
  defaultSize: 20,
  maxSize: 200,
  columns: [
    { id: "name", header: "Technician", renderer: "text", pin: "left" },
    { id: "skill", header: "Skill", renderer: "badge" },
    { id: "base", header: "Base", renderer: "text" },
    {
      id: "hours",
      header: "Day",
      renderer: "heatmap",
      format: { type: "number" },
      aggregation: "sum",
      repeat: "TECHNICIAN_CAPACITY_DAYS",
    },
    { id: "dayStates", header: "Day state", renderer: "badge", planned: "chips", repeat: "TECHNICIAN_CAPACITY_DAYS" },
    { id: "bookedHours", header: "Booked", renderer: "number", format: { type: "number" }, aggregation: "sum" },
    { id: "capacityHours", header: "Capacity", renderer: "number", format: { type: "number" }, aggregation: "sum" },
    { id: "utilisation", header: "Utilisation", renderer: "progress", variant: "bar", format: { type: "percentage" } },
  ],
  generate,
  kpis,
});
