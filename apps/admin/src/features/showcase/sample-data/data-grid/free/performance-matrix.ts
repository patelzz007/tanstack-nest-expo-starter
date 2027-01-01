// Free-example data F2, Performance matrix: a thousand made-up people, each with a score for 36 weeks and their
// total, for the free example that windows rows and columns at once (owner answer 4). Lazy: a row is made from its own
// seed when it is read, so a window of the matrix never makes the rows before it.

import { z } from "zod";

import { defineSampleDataset } from "../toolkit/sample-dataset";
import { samplePerson } from "../toolkit/sample-names";
import type { NonEmptyList, SampleRandom } from "../toolkit/sample-random";
import { addDays } from "../toolkit/sample-time";
import { recordId } from "../toolkit/sample-values";

/** The week columns: the Monday of each of 36 weeks from 5 January 2026, as local dates. */
export const PERFORMANCE_MATRIX_WEEKS: readonly string[] = Array.from({ length: 36 }, (_, index): string =>
  addDays("2026-01-05", index * 7),
);

/** The teams the people are in. */
const TEAMS: NonEmptyList<string> = ["Platform", "Mobile", "Data", "Design", "Sales", "Support"];

/** One person's weeks. Each score is a whole number from 0 to 100; the total is their sum. */
export const PerformanceMatrixRowSchema = z.object({
  id: z.string(),
  name: z.string(),
  initials: z.string().length(2),
  team: z.string(),
  scores: z.record(z.string(), z.int().min(0).max(100)),
  total: z.int().min(0),
});

/** One person's weeks. */
export type PerformanceMatrixRow = z.output<typeof PerformanceMatrixRowSchema>;

/** The person at `index`, from their own stream: a steady level with some noise from week to week. */
function rowAt(random: SampleRandom, index: number): PerformanceMatrixRow {
  const person = samplePerson(random);
  const level = random.integer(35, 85);
  const values = PERFORMANCE_MATRIX_WEEKS.map((): number => Math.min(100, Math.max(0, level + random.integer(-20, 20))));
  return {
    id: recordId("PER", index + 1, 5),
    name: person.fullName,
    initials: person.initials,
    team: random.pick(TEAMS),
    scores: Object.fromEntries(
      PERFORMANCE_MATRIX_WEEKS.map((week, position): [string, number] => [week, values.at(position) ?? 0]),
    ),
    total: values.reduce((sum, value): number => sum + value, 0),
  };
}

/** Free-example data F2's dataset. */
export const performanceMatrixDataset = defineSampleDataset<PerformanceMatrixRow>({
  scenario: {
    id: "performance-matrix",
    number: "F2",
    title: "Performance matrix",
    catalogue: "free",
    entry: "DataTable",
    preset: "matrix",
  },
  mode: "lazy",
  rowSchema: PerformanceMatrixRowSchema,
  rowId: (row): string => row.id,
  defaultSize: 1000,
  maxSize: 10_000,
  columns: [
    { id: "name", header: "Person", renderer: "avatar", pin: "left" },
    { id: "team", header: "Team", renderer: "text" },
    { id: "scores", header: "Week", renderer: "heatmap", repeat: "PERFORMANCE_MATRIX_WEEKS" },
    { id: "total", header: "Total", renderer: "number", format: { type: "number" }, pin: "right", aggregation: "sum" },
  ],
  rowAt,
});
