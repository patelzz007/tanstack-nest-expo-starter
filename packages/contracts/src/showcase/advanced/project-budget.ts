// The rows of the showcase's project-budget dataset (Advanced scenario 26), as `/showcase-datasets/project-budget`
// serves them: eight projects, each with three workstreams as detail rows, with budget, committed and actual spend,
// the estimate to complete, the burn, a schedule and a decision on every project at risk. The dataset's workbook works
// the same numbers out by formula. The API stores them as plain JSON; a sheet parses them with this schema.

import { z } from "zod";

/** The decisions a project at risk may take. */
export const PROJECT_BUDGET_DECISIONS: readonly string[] = ["cover", "adjust", "hold"];

/** One project (depth 0) or workstream (depth 1). Money is in sen; dates are local dates. */
export const ProjectBudgetRowSchema = z.object({
  id: z.string(),
  parentId: z.string().nullable(),
  depth: z.int().min(0).max(1),
  name: z.string(),
  owner: z.string(),
  startDate: z.iso.date(),
  endDate: z.iso.date(),
  progress: z.int().min(0).max(100),
  budget: z.int().min(0),
  committed: z.int().min(0),
  actual: z.int().min(0),
  estimateToComplete: z.int().min(0),
  forecast: z.int().min(0),
  variance: z.int(),
  contingency: z.int().min(0),
  burnRate: z.number().min(0),
  atRisk: z.boolean(),
  status: z.enum(["on track", "watch", "at risk"]),
  decision: z.enum(["cover", "adjust", "hold"]).nullable(),
});
export type ProjectBudgetRow = z.output<typeof ProjectBudgetRowSchema>;
