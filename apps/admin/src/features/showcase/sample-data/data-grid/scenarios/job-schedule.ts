// Scenario 22, Job Schedule: crews against four weeks of workdays. Each day cell holds the crew's jobs as hour chips,
// with delivery and inspection marks; a day booked past eight hours with two jobs is a double booking. The daily
// load row sums the hours per day, and `lostDays` is what the "make up lost days" slide shifts.

import { z } from "zod";

import { defineSampleDataset, type SampleKpiInput } from "../toolkit/sample-dataset";
import { sampleTeam } from "../toolkit/sample-names";
import type { NonEmptyList, SampleRandom } from "../toolkit/sample-random";
import { localDates } from "../toolkit/sample-time";

/** The schedule's 20 workdays, from Monday 30 November 2026. */
export const JOB_SCHEDULE_DAYS: readonly string[] = localDates("2026-11-30", 20, true);
/** A crew's working day, in hours; more than this with two jobs is a double booking. */
export const JOB_DAY_HOURS = 8;

const TRADES: NonEmptyList<string> = ["Electrical", "Plumbing", "Carpentry", "Painting", "Tiling", "Roofing"];
const SITES: NonEmptyList<string> = [
  "Bangsar Terrace",
  "Klang Warehouse",
  "Cheras Clinic",
  "Subang Office",
  "Seremban Shoplots",
  "Nilai Depot",
];
/** The crews (ours: the public page does not say how many). */
const CREW_COUNT = 8;

/** One job in a day cell. */
const JobSchema = z.object({ site: z.string(), hours: z.int().min(1).max(JOB_DAY_HOURS) });

/** One day of one crew. */
const DaySchema = z.object({
  jobs: z.array(JobSchema).max(2),
  hours: z.int().min(0),
  delivery: z.boolean(),
  inspection: z.boolean(),
  doubleBooked: z.boolean(),
});

/** One crew's four weeks. */
export const JobScheduleRowSchema = z.object({
  id: z.string(),
  crew: z.string(),
  lead: z.string(),
  trade: z.string(),
  days: z.record(z.string(), DaySchema),
  totalHours: z.int().min(0),
  doubleBookings: z.int().min(0),
  lostDays: z.int().min(0),
});

/** One crew. */
export type JobScheduleRow = z.output<typeof JobScheduleRowSchema>;

/** One day cell. */
export type JobScheduleDay = z.output<typeof DaySchema>;

/** A day: none, one or two jobs, and the marks. */
function dayOf(random: SampleRandom): JobScheduleDay {
  const count = random.weighted<number>([
    { value: 0, weight: 2 },
    { value: 1, weight: 6 },
    { value: 2, weight: 2 },
  ]);
  const jobs = Array.from({ length: count }, (): z.output<typeof JobSchema> => ({
    site: random.pick(SITES),
    hours: random.integer(2, JOB_DAY_HOURS),
  }));
  const hours = jobs.reduce((sum, job): number => sum + job.hours, 0);
  return {
    jobs,
    hours,
    delivery: random.chance(0.12),
    inspection: random.chance(0.08),
    doubleBooked: jobs.length === 2 && hours > JOB_DAY_HOURS,
  };
}

/** The crews. */
function generate(random: SampleRandom, size: number): JobScheduleRow[] {
  const leads = sampleTeam(random.fork("leads"), CREW_COUNT);
  return leads.slice(0, size).map((lead, index): JobScheduleRow => {
    const days = JOB_SCHEDULE_DAYS.map((day): [string, JobScheduleDay] => [day, dayOf(random)]);
    return {
      id: `CREW-${String(index + 1)}`,
      crew: `Crew ${String(index + 1)}`,
      lead: lead.fullName,
      trade: random.pick(TRADES),
      days: Object.fromEntries(days),
      totalHours: days.reduce((sum, [, day]): number => sum + day.hours, 0),
      doubleBookings: days.filter(([, day]): boolean => day.doubleBooked).length,
      lostDays: random.integer(0, 2),
    };
  });
}

/** The daily load: each day's hours across the crews shown. */
export function dailyLoadOf(rows: readonly JobScheduleRow[]): Record<string, number> {
  return Object.fromEntries(
    JOB_SCHEDULE_DAYS.map((day): [string, number] => [day, rows.reduce((sum, row): number => sum + row.days[day].hours, 0)]),
  );
}

/** The strip: booked hours, double bookings and the busiest day's load. */
function kpis(rows: readonly JobScheduleRow[]): SampleKpiInput[] {
  return [
    {
      id: "hours",
      label: "Booked hours",
      format: { type: "number" },
      value: { current: rows.reduce((sum, row): number => sum + row.totalHours, 0) },
      source: { columnId: "totalHours", aggregation: "sum" },
    },
    {
      id: "doubleBookings",
      label: "Double bookings",
      format: { type: "number" },
      value: { current: rows.reduce((sum, row): number => sum + row.doubleBookings, 0), polarity: "lower" },
      source: { columnId: "doubleBookings", aggregation: "sum" },
    },
    {
      id: "peakLoad",
      label: "Busiest day (hours)",
      format: { type: "number" },
      value: { current: Math.max(0, ...Object.values(dailyLoadOf(rows))) },
    },
  ];
}

/** Scenario 22's dataset. */
export const jobScheduleDataset = defineSampleDataset<JobScheduleRow>({
  scenario: {
    id: "job-schedule",
    number: "22",
    title: "Job Schedule",
    catalogue: "advanced",
    entry: "DataTable",
    preset: "matrix",
  },
  mode: "eager",
  rowSchema: JobScheduleRowSchema,
  rowId: (row): string => row.id,
  defaultSize: CREW_COUNT,
  maxSize: CREW_COUNT,
  columns: [
    { id: "crew", header: "Crew", renderer: "text", pin: "left" },
    { id: "lead", header: "Lead", renderer: "avatar" },
    { id: "trade", header: "Trade", renderer: "badge" },
    { id: "days", header: "Day", renderer: "badge", planned: "chips", editable: true, repeat: "JOB_SCHEDULE_DAYS" },
    { id: "totalHours", header: "Hours", renderer: "number", format: { type: "number" }, aggregation: "sum", pin: "right" },
    { id: "doubleBookings", header: "Double bookings", renderer: "number", format: { type: "number" }, aggregation: "sum" },
    { id: "lostDays", header: "Lost days", renderer: "number", format: { type: "number" }, aggregation: "sum" },
  ],
  generate,
  kpis,
});
