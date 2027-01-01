// Scenario 26, Project Budget: eight projects, each with three workstreams as expandable detail rows, with budget,
// committed and actual spend, the estimate to complete, the burn, a schedule (start and end dates for the timeline),
// and a cover / adjust / hold decision on every project at risk. Contingency is held on the project, never on a
// workstream, so its column adds up across both levels. The workbook works the same numbers out by formula: forecast,
// remaining, burn and the at-risk flag per project, and a total row.

import { z } from "zod";

import { defineSampleDataset, type SampleKpiInput } from "../toolkit/sample-dataset";
import { sampleTeam } from "../toolkit/sample-names";
import type { SampleRandom } from "../toolkit/sample-random";
import { addDays } from "../toolkit/sample-time";
import { percentOf, roundMoneyBetween, SAMPLE_CURRENCY, SEN_PER_RINGGIT, sumMinorUnits } from "../toolkit/sample-values";
import { SampleSheet, sampleWorkbook, type SampleWorkbook } from "../toolkit/sample-workbook";

const PROJECTS: readonly string[] = [
  "Warehouse automation",
  "Klang depot refit",
  "Mobile ordering app",
  "Cold-chain upgrade",
  "Penang showroom",
  "ERP migration",
  "Solar rooftop",
  "Staff academy",
];
const WORKSTREAMS: readonly string[] = ["Design", "Build", "Rollout"];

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

/** One row. */
export type ProjectBudgetRow = z.output<typeof ProjectBudgetRowSchema>;

/** A workstream's drawn money and dates. */
interface Workstream {
  readonly id: string;
  readonly name: string;
  readonly owner: string;
  readonly startDate: string;
  readonly endDate: string;
  readonly progress: number;
  readonly budget: number;
  readonly committed: number;
  readonly actual: number;
  readonly estimateToComplete: number;
}

/** A project: its workstreams, its contingency and, when at risk, its decision. */
interface Project {
  readonly id: string;
  readonly name: string;
  readonly owner: string;
  readonly contingency: number;
  readonly decision: "cover" | "adjust" | "hold";
  readonly workstreams: readonly Workstream[];
}

/** Whole ringgit, as sen: every amount here is, so the workbook's sums are exact. */
function wholeRinggit(sen: number): number {
  return Math.round(sen / SEN_PER_RINGGIT) * SEN_PER_RINGGIT;
}

/** The projects, drawn once per seed for both the rows and the workbook. */
function projectsOf(random: SampleRandom): Project[] {
  const owners = sampleTeam(random.fork("owners"), 6);
  return PROJECTS.map((name, projectIndex): Project => {
    const id = `p${String(projectIndex + 1)}`;
    let start = addDays("2026-01-05", random.integer(0, 120));
    const workstreams = WORKSTREAMS.map((stream, streamIndex): Workstream => {
      const budget = roundMoneyBetween(random, 40_000, 600_000);
      const progress = random.integer(5, 95);
      const committed = wholeRinggit(budget * random.decimal(0.3, 1.05, 2));
      const actual = wholeRinggit(committed * random.decimal(0.4, 1, 2));
      const estimateToComplete = wholeRinggit((budget - actual) * random.decimal(0.6, 1.6, 2));
      const startDate = start;
      const endDate = addDays(startDate, random.integer(30, 120));
      start = addDays(endDate, 1);
      return {
        id: `${id}w${String(streamIndex + 1)}`,
        name: stream,
        owner: random.pick(owners).fullName,
        startDate,
        endDate,
        progress,
        budget,
        committed,
        actual,
        estimateToComplete: Math.max(0, estimateToComplete),
      };
    });
    const budget = sumMinorUnits(workstreams.map((stream): number => stream.budget));
    return {
      id,
      name,
      owner: random.pick(owners).fullName,
      contingency: wholeRinggit(budget * random.decimal(0.03, 0.12, 2)),
      decision: random.pick<Project["decision"]>(["cover", "adjust", "hold"]),
      workstreams,
    };
  });
}

/** A row from its money: the forecast, the variance, the burn and the status follow from it. */
function rowOf(
  base: Pick<
    ProjectBudgetRow,
    | "id"
    | "parentId"
    | "depth"
    | "name"
    | "owner"
    | "startDate"
    | "endDate"
    | "progress"
    | "budget"
    | "committed"
    | "actual"
    | "estimateToComplete"
    | "contingency"
  >,
  decision: Project["decision"],
): ProjectBudgetRow {
  const forecast = base.actual + base.estimateToComplete;
  const atRisk = forecast > base.budget + base.contingency;
  return {
    ...base,
    forecast,
    variance: base.budget - forecast,
    burnRate: percentOf(base.actual, base.budget),
    atRisk,
    status: atRisk ? "at risk" : forecast > base.budget ? "watch" : "on track",
    decision: atRisk && base.depth === 0 ? decision : null,
  };
}

/** The rows: each project followed by its workstreams. */
function rowsOf(projects: readonly Project[]): ProjectBudgetRow[] {
  return projects.flatMap((project): ProjectBudgetRow[] => {
    const streams = project.workstreams;
    const [firstStream] = streams;
    const sum = (pick: (stream: Workstream) => number): number => sumMinorUnits(streams.map(pick));
    const budget = sum((stream) => stream.budget);
    const parent = rowOf(
      {
        id: project.id,
        parentId: null,
        depth: 0,
        name: project.name,
        owner: project.owner,
        // The workstreams run one after another, so the project spans the first one's start to the last one's end.
        startDate: firstStream.startDate,
        endDate: streams[streams.length - 1].endDate,
        progress: Math.round(streams.reduce((total, stream): number => total + stream.progress * stream.budget, 0) / budget),
        budget,
        committed: sum((stream) => stream.committed),
        actual: sum((stream) => stream.actual),
        estimateToComplete: sum((stream) => stream.estimateToComplete),
        contingency: project.contingency,
      },
      project.decision,
    );
    const children = streams.map((stream): ProjectBudgetRow =>
      rowOf({ ...stream, parentId: project.id, depth: 1, contingency: 0 }, project.decision),
    );
    return [parent, ...children];
  });
}

/** The tiles: projects at risk, contingency held, overall burn and the forecast variance. */
function kpis(rows: readonly ProjectBudgetRow[]): SampleKpiInput[] {
  const projects = rows.filter((row): boolean => row.depth === 0);
  const budget = sumMinorUnits(projects.map((row): number => row.budget));
  return [
    {
      id: "atRisk",
      label: "At risk",
      format: { type: "number" },
      value: { current: projects.filter((row): boolean => row.atRisk).length, polarity: "lower" },
    },
    {
      id: "contingency",
      label: "Contingency",
      format: { type: "currency", currency: SAMPLE_CURRENCY },
      value: { current: sumMinorUnits(rows.map((row): number => row.contingency)) },
      source: { columnId: "contingency", aggregation: "sum" },
    },
    {
      id: "burn",
      label: "Burn",
      format: { type: "percentage" },
      value: { current: percentOf(sumMinorUnits(projects.map((row): number => row.actual)), budget) },
    },
    {
      id: "variance",
      label: "Forecast variance",
      format: { type: "currency", currency: SAMPLE_CURRENCY },
      value: { current: sumMinorUnits(projects.map((row): number => row.variance)) },
    },
  ];
}

const MONEY_COLUMNS = ["budget", "committed", "actual", "estimateToComplete", "contingency", "forecast", "remaining"];

/** The workbook: one row per project and a total row; forecast, remaining, burn and at-risk by formula. */
function workbookOf(random: SampleRandom): SampleWorkbook {
  const rows = rowsOf(projectsOf(random)).filter((row): boolean => row.depth === 0);
  const sheet = new SampleSheet(
    "budget",
    "Budget",
    [...rows.map((row): string => row.id), "total"],
    ["name", ...MONEY_COLUMNS, "burn", "atRisk"],
  );
  for (const row of rows) {
    const at = (column: string): string => sheet.address(row.id, column);
    sheet
      .text(row.id, "name", row.name)
      .money(row.id, "budget", row.budget)
      .money(row.id, "committed", row.committed)
      .money(row.id, "actual", row.actual)
      .money(row.id, "estimateToComplete", row.estimateToComplete)
      .money(row.id, "contingency", row.contingency)
      .formula(row.id, "forecast", `=${at("actual")}+${at("estimateToComplete")}`)
      .formula(row.id, "remaining", `=${at("budget")}-${at("actual")}`)
      .formula(row.id, "burn", `=ROUND(${at("actual")}/${at("budget")}*100,1)`)
      .formula(row.id, "atRisk", `=IF(${at("forecast")}>${at("budget")}+${at("contingency")},1,0)`);
  }
  const ids = rows.map((row): string => row.id);
  const [first] = ids;
  const last = ids[ids.length - 1];
  sheet.text("total", "name", "Total");
  for (const column of [...MONEY_COLUMNS, "atRisk"]) {
    sheet.formula("total", column, `=SUM(${sheet.range(first, column, last, column)})`);
  }
  sheet.formula("total", "burn", `=ROUND(${sheet.address("total", "actual")}/${sheet.address("total", "budget")}*100,1)`);
  const total = (pick: (row: ProjectBudgetRow) => number): number => sumMinorUnits(rows.map(pick));
  sheet
    .moneyCheck(
      "total",
      "budget",
      "Total budget",
      total((row) => row.budget),
    )
    .moneyCheck(
      "total",
      "actual",
      "Total actual spend",
      total((row) => row.actual),
    )
    .moneyCheck(
      "total",
      "forecast",
      "Total forecast",
      total((row) => row.forecast),
    )
    .moneyCheck(
      "total",
      "contingency",
      "Total contingency",
      total((row) => row.contingency),
    )
    .check("total", "atRisk", "Projects at risk", rows.filter((row): boolean => row.atRisk).length);
  return sampleWorkbook([sheet]);
}

/** Scenario 26's dataset. */
export const projectBudgetDataset = defineSampleDataset<ProjectBudgetRow>({
  scenario: {
    id: "project-budget",
    number: "26",
    title: "Project Budget",
    catalogue: "advanced",
    entry: "DataTable",
    preset: "reviewQueue",
  },
  mode: "eager",
  rowSchema: ProjectBudgetRowSchema,
  rowId: (row): string => row.id,
  defaultSize: PROJECTS.length * (WORKSTREAMS.length + 1),
  maxSize: PROJECTS.length * (WORKSTREAMS.length + 1),
  columns: [
    { id: "name", header: "Project", renderer: "text", pin: "left" },
    { id: "owner", header: "Owner", renderer: "avatar" },
    { id: "startDate", header: "Schedule", renderer: "strip", variant: "span", format: { type: "localDate" } },
    { id: "endDate", header: "Ends", renderer: "date", format: { type: "localDate" } },
    { id: "progress", header: "Progress", renderer: "progress", variant: "bar", format: { type: "number" } },
    {
      id: "budget",
      header: "Budget",
      renderer: "currency",
      format: { type: "currency", currency: SAMPLE_CURRENCY },
      aggregation: "sum",
    },
    {
      id: "committed",
      header: "Committed",
      renderer: "currency",
      format: { type: "currency", currency: SAMPLE_CURRENCY },
      aggregation: "sum",
    },
    {
      id: "actual",
      header: "Spent",
      renderer: "currency",
      format: { type: "currency", currency: SAMPLE_CURRENCY },
      aggregation: "sum",
    },
    { id: "burnRate", header: "Burn", renderer: "progress", variant: "bar", format: { type: "percentage" } },
    {
      id: "forecast",
      header: "Forecast",
      renderer: "currency",
      format: { type: "currency", currency: SAMPLE_CURRENCY },
      aggregation: "sum",
    },
    {
      id: "variance",
      header: "Variance",
      renderer: "currency",
      format: { type: "currency", currency: SAMPLE_CURRENCY },
      aggregation: "sum",
    },
    {
      id: "contingency",
      header: "Contingency",
      renderer: "currency",
      format: { type: "currency", currency: SAMPLE_CURRENCY },
      aggregation: "sum",
    },
    { id: "status", header: "Status", renderer: "status" },
    { id: "decision", header: "Decision", renderer: "badge", editable: true },
  ],
  generate: (random, size): ProjectBudgetRow[] => rowsOf(projectsOf(random.fork("workbook"))).slice(0, size),
  kpis,
  workbook: workbookOf,
});
