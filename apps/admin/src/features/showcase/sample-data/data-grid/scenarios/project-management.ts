// Extra scenario E5, Project management: tasks grouped by project, with an owner and a status to edit, progress that
// follows the status, budget and spend for the totals, and hours for the workload.

import { z } from "zod";

import { defineSampleDataset, type SampleKpiInput } from "../toolkit/sample-dataset";
import { sampleTeam } from "../toolkit/sample-names";
import type { NonEmptyList, SampleRandom } from "../toolkit/sample-random";
import { addDays, localDateOf, SAMPLE_WINDOW_START_MS } from "../toolkit/sample-time";
import { recordId, roundMoneyBetween, SAMPLE_CURRENCY, sumMinorUnits } from "../toolkit/sample-values";

/** The projects tasks are grouped under. */
export const PROJECT_NAMES: NonEmptyList<string> = [
  "Penang warehouse fit-out",
  "Loyalty app relaunch",
  "Payroll migration",
  "Sabah depot expansion",
  "Catalogue photography",
  "Supplier portal",
];
const TASKS: NonEmptyList<string> = [
  "Scope",
  "Design review",
  "Procurement",
  "Build",
  "Testing",
  "Training",
  "Handover",
  "Sign-off",
];

const TaskStatusSchema = z.enum(["todo", "in-progress", "review", "blocked", "done"]);
type TaskStatus = z.output<typeof TaskStatusSchema>;

/** The progress a task of each status may show, in percent. */
const PROGRESS_RANGE: Readonly<Record<TaskStatus, readonly [number, number]>> = {
  todo: [0, 0],
  "in-progress": [10, 80],
  review: [80, 95],
  blocked: [5, 70],
  done: [100, 100],
};

/** One task. Money is in sen. */
export const ProjectTaskSchema = z.object({
  id: z.string(),
  project: z.string(),
  title: z.string(),
  owner: z.string(),
  status: TaskStatusSchema,
  priority: z.enum(["Low", "Medium", "High"]),
  progress: z.int().min(0).max(100),
  budget: z.int().min(0),
  spent: z.int().min(0),
  estimateHours: z.int().min(1),
  loggedHours: z.int().min(0),
  startDate: z.iso.date(),
  dueDate: z.iso.date(),
});

/** One task. */
export type ProjectTask = z.output<typeof ProjectTaskSchema>;

/** The tasks. */
function generate(random: SampleRandom, size: number): ProjectTask[] {
  const team = sampleTeam(random.fork("team"), 10);
  return Array.from({ length: size }, (_, index): ProjectTask => {
    const status = random.weighted<TaskStatus>([
      { value: "todo", weight: 3 },
      { value: "in-progress", weight: 4 },
      { value: "review", weight: 2 },
      { value: "blocked", weight: 1 },
      { value: "done", weight: 4 },
    ]);
    const [low, high] = PROGRESS_RANGE[status];
    const progress = random.integer(low, high);
    const budget = roundMoneyBetween(random, 2_000, 60_000);
    const estimateHours = random.integer(8, 160);
    const startDate = addDays(localDateOf(SAMPLE_WINDOW_START_MS), random.integer(150, 330));
    return {
      id: recordId("TSK", index + 1, 4),
      project: random.pick(PROJECT_NAMES),
      title: random.pick(TASKS),
      owner: random.pick(team).fullName,
      status,
      priority: random.pick<ProjectTask["priority"]>(["Low", "Medium", "High"]),
      progress,
      budget,
      spent: Math.round(budget * (progress / 100) * random.decimal(0.7, 1.3, 2)),
      estimateHours,
      loggedHours: Math.round(estimateHours * (progress / 100) * random.decimal(0.8, 1.4, 2)),
      startDate,
      dueDate: addDays(startDate, random.integer(7, 90)),
    };
  });
}

/** The KPI strip: budget, spend and how much of the work is done. */
function kpis(rows: readonly ProjectTask[]): SampleKpiInput[] {
  const budget = sumMinorUnits(rows.map((row): number => row.budget));
  return [
    {
      id: "budget",
      label: "Budget",
      format: { type: "currency", currency: SAMPLE_CURRENCY },
      value: { current: budget },
      source: { columnId: "budget", aggregation: "sum" },
    },
    {
      id: "spent",
      label: "Spent",
      format: { type: "currency", currency: SAMPLE_CURRENCY },
      value: { current: sumMinorUnits(rows.map((row): number => row.spent)), target: budget, polarity: "lower" },
      source: { columnId: "spent", aggregation: "sum" },
    },
    {
      id: "loggedHours",
      label: "Hours logged",
      format: { type: "number" },
      value: { current: rows.reduce((sum, row): number => sum + row.loggedHours, 0) },
      source: { columnId: "loggedHours", aggregation: "sum" },
    },
  ];
}

/** Extra scenario E5's dataset. */
export const projectManagementDataset = defineSampleDataset<ProjectTask>({
  scenario: {
    id: "project-management",
    number: "E5",
    title: "Project management",
    catalogue: "extra",
    entry: "DataTable",
    preset: "reviewQueue",
  },
  mode: "eager",
  rowSchema: ProjectTaskSchema,
  rowId: (row): string => row.id,
  defaultSize: 72,
  maxSize: 500,
  columns: [
    { id: "project", header: "Project", renderer: "text" },
    { id: "title", header: "Task", renderer: "text", pin: "left" },
    { id: "owner", header: "Owner", renderer: "avatar", editable: true },
    { id: "status", header: "Status", renderer: "status", editable: true },
    { id: "priority", header: "Priority", renderer: "badge" },
    { id: "progress", header: "Progress", renderer: "progress", variant: "bar", aggregation: "average" },
    {
      id: "budget",
      header: "Budget",
      renderer: "currency",
      format: { type: "currency", currency: SAMPLE_CURRENCY },
      aggregation: "sum",
    },
    {
      id: "spent",
      header: "Spent",
      renderer: "currency",
      format: { type: "currency", currency: SAMPLE_CURRENCY },
      aggregation: "sum",
    },
    { id: "estimateHours", header: "Estimate (h)", renderer: "number", format: { type: "number" }, aggregation: "sum" },
    { id: "loggedHours", header: "Logged (h)", renderer: "number", format: { type: "number" }, aggregation: "sum" },
    { id: "dueDate", header: "Due", renderer: "date", format: { type: "localDate" } },
  ],
  generate,
  kpis,
});
