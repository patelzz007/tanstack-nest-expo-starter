// Scenario 22, Job Schedule: crews against four weeks of workdays. Each day cell holds the crew's jobs as hour chips,
// with delivery and inspection marks; a day booked past eight hours with two jobs is a double booking. The daily
// load row sums the hours per day, and `lostDays` is what the "make up lost days" slide shifts.

import {
  dailyLoadOf,
  JOB_CREW_COUNT,
  JOB_DAY_HOURS,
  JOB_SCHEDULE_DAYS,
  type JobScheduleDay,
  JobScheduleJobSchema,
  type JobScheduleRow,
  JobScheduleRowSchema,
} from "@repo/contracts/showcase";
import type { z } from "zod";

import { defineSampleDataset, type SampleKpiInput } from "../toolkit/sample-dataset";
import { sampleTeam } from "../toolkit/sample-names";
import type { NonEmptyList, SampleRandom } from "../toolkit/sample-random";

export { dailyLoadOf, JOB_DAY_HOURS, JOB_SCHEDULE_DAYS, JobScheduleRowSchema, type JobScheduleDay, type JobScheduleRow };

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
const CREW_COUNT = JOB_CREW_COUNT;

/** A day: none, one or two jobs, and the marks. */
function dayOf(random: SampleRandom): JobScheduleDay {
  const count = random.weighted<number>([
    { value: 0, weight: 2 },
    { value: 1, weight: 6 },
    { value: 2, weight: 2 },
  ]);
  const jobs = Array.from({ length: count }, (): z.output<typeof JobScheduleJobSchema> => ({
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
    { id: "days", header: "Day", renderer: "chips", editable: true, repeat: "JOB_SCHEDULE_DAYS" },
    { id: "totalHours", header: "Hours", renderer: "number", format: { type: "number" }, aggregation: "sum", pin: "right" },
    { id: "doubleBookings", header: "Double bookings", renderer: "number", format: { type: "number" }, aggregation: "sum" },
    { id: "lostDays", header: "Lost days", renderer: "number", format: { type: "number" }, aggregation: "sum" },
  ],
  generate,
  kpis,
});
