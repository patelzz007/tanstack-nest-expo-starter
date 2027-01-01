// The rows of the showcase's performance-matrix dataset (free-example data F2), as `/showcase-datasets/performance-matrix`
// serves them: a thousand made-up people, each with a score for 36 weeks and their total.

import { z } from "zod";

const DAY_MS = 86_400_000;
const WEEK_COUNT = 36;
/** The Monday of the first week, 5 January 2026. */
const FIRST_WEEK_MS = Date.UTC(2026, 0, 5);

/** The week columns: the Monday of each of the 36 weeks, as local dates (`2026-01-05`), the keys of `scores`. */
export const PERFORMANCE_MATRIX_WEEKS: readonly string[] = Array.from({ length: WEEK_COUNT }, (_, index): string =>
  new Date(FIRST_WEEK_MS + index * 7 * DAY_MS).toISOString().slice(0, 10),
);

/** One person's weeks. Each score is a whole number from 0 to 100; the total is their sum. */
export const PerformanceMatrixRowSchema = z.object({
  id: z.string(),
  name: z.string(),
  initials: z.string().length(2),
  team: z.string(),
  scores: z.record(z.string(), z.int().min(0).max(100)),
  total: z.int().min(0),
});
export type PerformanceMatrixRow = z.output<typeof PerformanceMatrixRowSchema>;
