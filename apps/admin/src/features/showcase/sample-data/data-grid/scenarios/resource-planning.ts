// Extra scenario E6, Resource planning: people × weeks, each cell the hours allocated that week (editable), against the
// person's weekly capacity. A week above capacity is over-allocated, which conditional formatting flags; the totals
// sum capacity and allocation.

import { z } from "zod";

import { defineSampleDataset, type SampleKpiInput } from "../toolkit/sample-dataset";
import { sampleTeam } from "../toolkit/sample-names";
import type { NonEmptyList, SampleRandom } from "../toolkit/sample-random";
import { addDays } from "../toolkit/sample-time";
import { recordId } from "../toolkit/sample-values";

/** The week columns: the Monday of each of 12 weeks from 5 October 2026, as local dates. */
export const RESOURCE_PLANNING_WEEKS: readonly string[] = Array.from({ length: 12 }, (_, index): string =>
  addDays("2026-10-05", index * 7),
);

const ROLES: NonEmptyList<string> = ["Designer", "Engineer", "Analyst", "Project lead", "Tester"];
const TEAMS: NonEmptyList<string> = ["Platform", "Retail apps", "Data", "Operations"];
const PROJECTS: NonEmptyList<string> = ["Loyalty app", "Payroll", "Supplier portal", "Warehouse", "Catalogue", "Support desk"];

/** One person. Hours are whole hours a week. */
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

/** One person. */
export type ResourceRow = z.output<typeof ResourceRowSchema>;

/** The people and their weeks. */
function generate(random: SampleRandom, size: number): ResourceRow[] {
  const people = sampleTeam(random.fork("people"), size);
  return people.map((person, index): ResourceRow => {
    const capacityHours = random.pick([40, 40, 40, 32, 24]);
    const hours = RESOURCE_PLANNING_WEEKS.map((): number => random.integer(0, Math.round(capacityHours * 1.3)));
    const allocatedHours = hours.reduce((sum, value): number => sum + value, 0);
    const totalCapacityHours = capacityHours * RESOURCE_PLANNING_WEEKS.length;
    return {
      id: recordId("RES", index + 1, 3),
      name: person.fullName,
      role: random.pick(ROLES),
      team: random.pick(TEAMS),
      capacityHours,
      allocation: Object.fromEntries(RESOURCE_PLANNING_WEEKS.map((week, position): [string, number] => [week, hours[position]])),
      allocatedHours,
      totalCapacityHours,
      utilisation: Math.round((allocatedHours / totalCapacityHours) * 1000) / 10,
      overAllocatedWeeks: hours.filter((value): boolean => value > capacityHours).length,
      projects: random.sample(PROJECTS, random.integer(1, 3)),
    };
  });
}

/** The totals: capacity, allocation and the people over capacity in some week. */
function kpis(rows: readonly ResourceRow[]): SampleKpiInput[] {
  return [
    {
      id: "capacity",
      label: "Capacity (h)",
      format: { type: "number" },
      value: { current: rows.reduce((sum, row): number => sum + row.totalCapacityHours, 0) },
      source: { columnId: "totalCapacityHours", aggregation: "sum" },
    },
    {
      id: "allocated",
      label: "Allocated (h)",
      format: { type: "number" },
      value: { current: rows.reduce((sum, row): number => sum + row.allocatedHours, 0) },
      source: { columnId: "allocatedHours", aggregation: "sum" },
    },
    {
      id: "overAllocated",
      label: "Over-allocated people",
      format: { type: "number" },
      value: { current: rows.filter((row): boolean => row.overAllocatedWeeks > 0).length, polarity: "lower" },
    },
  ];
}

/** Extra scenario E6's dataset. */
export const resourcePlanningDataset = defineSampleDataset<ResourceRow>({
  scenario: {
    id: "resource-planning",
    number: "E6",
    title: "Resource planning",
    catalogue: "extra",
    entry: "DataTable",
    preset: "matrix",
  },
  mode: "eager",
  rowSchema: ResourceRowSchema,
  rowId: (row): string => row.id,
  defaultSize: 40,
  maxSize: 300,
  columns: [
    { id: "name", header: "Person", renderer: "avatar", pin: "left" },
    { id: "role", header: "Role", renderer: "text" },
    { id: "team", header: "Team", renderer: "badge" },
    { id: "projects", header: "Projects", renderer: "badge", planned: "chips" },
    { id: "capacityHours", header: "Capacity a week (h)", renderer: "number", format: { type: "number" } },
    {
      id: "allocation",
      header: "Week of",
      renderer: "heatmap",
      format: { type: "number" },
      editable: true,
      repeat: "RESOURCE_PLANNING_WEEKS",
    },
    {
      id: "allocatedHours",
      header: "Allocated (h)",
      renderer: "number",
      format: { type: "number" },
      aggregation: "sum",
      pin: "right",
    },
    {
      id: "totalCapacityHours",
      header: "Capacity (h)",
      renderer: "number",
      format: { type: "number" },
      aggregation: "sum",
      pin: "right",
    },
    {
      id: "utilisation",
      header: "Utilisation",
      renderer: "percentage",
      format: { type: "percentage" },
      aggregation: "average",
      pin: "right",
    },
  ],
  generate,
  kpis,
});
