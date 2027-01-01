// Scenario 9, Service Visit Planner: 18 sites over a 21-day matrix of visit states. Days before the planner's "today"
// hold completed or missed visits; from today on, booked ones and unbooked markers (a visit that is due but has no
// slot). Coverage is the share of a site's due visits that are done or booked, which the column sorts riskiest first.
// The detail sheet's plan and history tabs read `visits` and `history`.

import {
  SERVICE_VISIT_DAYS,
  SERVICE_VISIT_SITE_COUNT,
  SERVICE_VISIT_TODAY,
  type ServiceVisitRow,
  ServiceVisitRecordSchema,
  ServiceVisitRowSchema,
  ServiceVisitStateSchema,
} from "@repo/contracts/showcase";
import { z } from "zod";

import { defineSampleDataset, type SampleKpiInput } from "../toolkit/sample-dataset";
import { companyName, sampleTeam } from "../toolkit/sample-names";
import { MALAYSIAN_STATES } from "../toolkit/sample-places";
import type { SampleRandom } from "../toolkit/sample-random";
import { addDays } from "../toolkit/sample-time";
import { percentOf, recordId } from "../toolkit/sample-values";

export { SERVICE_VISIT_DAYS, SERVICE_VISIT_SITE_COUNT, SERVICE_VISIT_TODAY, ServiceVisitRowSchema, type ServiceVisitRow };

const [FIRST_DAY] = SERVICE_VISIT_DAYS;

type VisitState = z.output<typeof ServiceVisitStateSchema>;

/** The state of a due visit on a day: done or missed in the past, booked or not yet from today. */
function dueVisitState(random: SampleRandom, day: string): VisitState {
  if (day < SERVICE_VISIT_TODAY) {
    return random.weighted<VisitState>([
      { value: "completed", weight: 5 },
      { value: "missed", weight: 1 },
    ]);
  }
  return random.weighted<VisitState>([
    { value: "booked", weight: 3 },
    { value: "unbooked", weight: 2 },
  ]);
}

/** The sites. */
function generate(random: SampleRandom, size: number): ServiceVisitRow[] {
  const technicians = sampleTeam(random.fork("technicians"), 6);
  return Array.from({ length: size }, (_, index): ServiceVisitRow => {
    const state = random.pick(MALAYSIAN_STATES);
    const visitsDue = random.integer(2, 6);
    const dueDays = new Set(random.sample(SERVICE_VISIT_DAYS, visitsDue));
    const visits = Object.fromEntries(
      SERVICE_VISIT_DAYS.map((day): [string, VisitState] => [day, dueDays.has(day) ? dueVisitState(random, day) : "none"]),
    );
    const covered = Object.values(visits).filter((visit): boolean => visit === "completed" || visit === "booked").length;
    return {
      id: recordId("SITE", index + 1, 3),
      site: companyName(random),
      state: state.name,
      town: random.pick(state.towns),
      technician: random.pick(technicians).fullName,
      visitsDue,
      visits,
      coverage: percentOf(covered, visitsDue),
      unbooked: Object.values(visits).filter((visit): boolean => visit === "unbooked").length,
      missed: Object.values(visits).filter((visit): boolean => visit === "missed").length,
      history: [3, 2, 1].map((monthsBack): ServiceVisitRow["history"][number] => ({
        date: addDays(FIRST_DAY, -30 * monthsBack + random.integer(0, 6)),
        outcome: random.chance(0.85) ? "completed" : "missed",
      })),
    };
  });
}

/** The mean of some numbers, or 0 for none (a view filtered to nothing). */
function averageOf(values: readonly number[]): number {
  return values.length === 0 ? 0 : values.reduce((sum, value): number => sum + value, 0) / values.length;
}

/** Visits still to book, visits missed, and the average coverage. */
function kpis(rows: readonly ServiceVisitRow[]): SampleKpiInput[] {
  const visits = rows.flatMap((row): VisitState[] => Object.values(row.visits));
  return [
    {
      id: "unbooked",
      label: "To book",
      format: { type: "number" },
      value: { current: visits.filter((visit): boolean => visit === "unbooked").length, polarity: "lower" },
    },
    {
      id: "missed",
      label: "Missed",
      format: { type: "number" },
      value: { current: visits.filter((visit): boolean => visit === "missed").length, polarity: "lower" },
    },
    {
      id: "coverage",
      label: "Average coverage",
      format: { type: "percentage" },
      value: { current: averageOf(rows.map((row): number => row.coverage)), target: 100 },
      source: { columnId: "coverage", aggregation: "average" },
    },
  ];
}

/** Scenario 9's dataset. */
export const serviceVisitPlannerDataset = defineSampleDataset<ServiceVisitRow>({
  scenario: {
    id: "service-visit-planner",
    number: "9",
    title: "Service Visit Planner",
    catalogue: "advanced",
    entry: "DataTable",
    preset: "matrix",
  },
  mode: "eager",
  rowSchema: ServiceVisitRecordSchema,
  rowId: (row): string => row.id,
  defaultSize: SERVICE_VISIT_SITE_COUNT,
  maxSize: 200,
  columns: [
    { id: "site", header: "Site", renderer: "text", pin: "left" },
    { id: "town", header: "Town", renderer: "text" },
    { id: "technician", header: "Technician", renderer: "avatar" },
    {
      id: "coverage",
      header: "Coverage",
      renderer: "percentage",
      format: { type: "percentage" },
      aggregation: "average",
      pin: "left",
    },
    { id: "visits", header: "Day", renderer: "status", editable: true, repeat: "SERVICE_VISIT_DAYS" },
  ],
  generate,
  kpis,
});
