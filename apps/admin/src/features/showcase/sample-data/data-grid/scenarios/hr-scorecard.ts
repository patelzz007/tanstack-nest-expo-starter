// Scenario 13, HR Scorecard: 24 people KPIs in six collapsible groups, each with its actual, an editable target, a
// tinted index cell (100 is on target, whichever way is good for the KPI) and a 12-month trend.

import { z } from "zod";

import { defineSampleDataset, type SampleKpiInput } from "../toolkit/sample-dataset";
import { sampleTeam } from "../toolkit/sample-names";
import type { SampleRandom } from "../toolkit/sample-random";
import { sampleSeries } from "../toolkit/sample-values";

/** How a KPI is measured. */
const UnitSchema = z.enum(["percent", "days", "count", "score"]);

/** One KPI as the scorecard lists it: its group, label, unit, which way is good, and the range its target sits in. */
interface KpiDefinition {
  readonly group: string;
  readonly label: string;
  readonly unit: z.output<typeof UnitSchema>;
  readonly polarity: "higher" | "lower";
  readonly min: number;
  readonly max: number;
}

/** The 24 KPIs, four to a group. Their names are ours; the public page gives only the count. */
const KPIS: readonly KpiDefinition[] = [
  { group: "Talent acquisition", label: "Time to hire", unit: "days", polarity: "lower", min: 20, max: 45 },
  { group: "Talent acquisition", label: "Offer acceptance", unit: "percent", polarity: "higher", min: 70, max: 95 },
  { group: "Talent acquisition", label: "Open roles", unit: "count", polarity: "lower", min: 10, max: 60 },
  { group: "Talent acquisition", label: "Hiring manager rating", unit: "score", polarity: "higher", min: 3, max: 5 },
  { group: "Retention", label: "Voluntary turnover", unit: "percent", polarity: "lower", min: 6, max: 18 },
  { group: "Retention", label: "First-year retention", unit: "percent", polarity: "higher", min: 75, max: 95 },
  { group: "Retention", label: "Regretted exits", unit: "count", polarity: "lower", min: 2, max: 20 },
  { group: "Retention", label: "Internal moves", unit: "count", polarity: "higher", min: 10, max: 40 },
  { group: "Learning", label: "Training hours per head", unit: "count", polarity: "higher", min: 12, max: 40 },
  { group: "Learning", label: "Course completion", unit: "percent", polarity: "higher", min: 60, max: 95 },
  { group: "Learning", label: "Certified staff", unit: "percent", polarity: "higher", min: 30, max: 70 },
  { group: "Learning", label: "Mentoring pairs", unit: "count", polarity: "higher", min: 15, max: 60 },
  { group: "Engagement", label: "Engagement index", unit: "score", polarity: "higher", min: 3, max: 5 },
  { group: "Engagement", label: "Survey response", unit: "percent", polarity: "higher", min: 55, max: 90 },
  { group: "Engagement", label: "Absence rate", unit: "percent", polarity: "lower", min: 2, max: 6 },
  { group: "Engagement", label: "Recognition awards", unit: "count", polarity: "higher", min: 20, max: 90 },
  { group: "Diversity and inclusion", label: "Women in leadership", unit: "percent", polarity: "higher", min: 25, max: 50 },
  { group: "Diversity and inclusion", label: "Pay equity gap", unit: "percent", polarity: "lower", min: 1, max: 8 },
  { group: "Diversity and inclusion", label: "Inclusion score", unit: "score", polarity: "higher", min: 3, max: 5 },
  {
    group: "Diversity and inclusion",
    label: "Accessibility requests closed",
    unit: "percent",
    polarity: "higher",
    min: 70,
    max: 98,
  },
  { group: "Compensation", label: "Market pay ratio", unit: "percent", polarity: "higher", min: 90, max: 110 },
  { group: "Compensation", label: "Benefits uptake", unit: "percent", polarity: "higher", min: 50, max: 90 },
  { group: "Compensation", label: "Payroll errors", unit: "count", polarity: "lower", min: 1, max: 15 },
  { group: "Compensation", label: "Days to resolve pay queries", unit: "days", polarity: "lower", min: 2, max: 10 },
];

/** The KPI groups, in order. */
export const HR_SCORECARD_GROUPS: readonly string[] = [...new Set(KPIS.map((kpi): string => kpi.group))];

/** One KPI. `index` is 100 on target, above it when better than target (for either polarity). */
export const HrScorecardRowSchema = z.object({
  id: z.string(),
  group: z.string(),
  kpi: z.string(),
  unit: UnitSchema,
  polarity: z.enum(["higher", "lower"]),
  owner: z.string(),
  actual: z.number().min(0),
  target: z.number().positive(),
  index: z.number().min(0),
  status: z.enum(["on-track", "at-risk", "off-track"]),
  trend: z.array(z.number().min(0)).length(12),
});

/** One KPI. */
export type HrScorecardRow = z.output<typeof HrScorecardRowSchema>;

/** The status an index reads as: on track from 100, at risk from 90, off track below. */
function statusOf(index: number): HrScorecardRow["status"] {
  if (index >= 100) {
    return "on-track";
  }
  return index >= 90 ? "at-risk" : "off-track";
}

/** The 24 KPIs. */
function generate(random: SampleRandom, size: number): HrScorecardRow[] {
  const owners = sampleTeam(random.fork("owners"), 6);
  return KPIS.slice(0, size).map((definition, position): HrScorecardRow => {
    const decimals = definition.unit === "count" ? 0 : 1;
    const target = Math.max(1, random.decimal(definition.min, definition.max, decimals));
    const actual = random.decimal(target * 0.75, target * 1.25, decimals);
    const better = definition.polarity === "higher" ? actual / target : target / Math.max(actual, 0.1);
    const index = Math.round(better * 1000) / 10;
    return {
      id: `HR-${String(position + 1).padStart(2, "0")}`,
      group: definition.group,
      kpi: definition.label,
      unit: definition.unit,
      polarity: definition.polarity,
      owner: random.pick(owners).fullName,
      actual,
      target,
      index,
      status: statusOf(index),
      trend: sampleSeries(random, { length: 12, start: actual * 0.9, volatility: target * 0.06, min: 0, decimals }),
    };
  });
}

/** The strip: how many KPIs are shown, their average index, and how many are on track. */
function kpis(rows: readonly HrScorecardRow[]): SampleKpiInput[] {
  const total = rows.reduce((sum, row): number => sum + row.index, 0);
  return [
    {
      id: "kpis",
      label: "KPIs",
      format: { type: "number" },
      value: { current: rows.length },
      source: { columnId: "index", aggregation: "count" },
    },
    {
      id: "averageIndex",
      label: "Average index",
      format: { type: "number", maximumFractionDigits: 1 },
      value: { current: rows.length === 0 ? 0 : total / rows.length, target: 100 },
      source: { columnId: "index", aggregation: "average" },
    },
    {
      id: "onTrack",
      label: "On track",
      format: { type: "number" },
      value: { current: rows.filter((row): boolean => row.status === "on-track").length },
    },
  ];
}

/** Scenario 13's dataset. */
export const hrScorecardDataset = defineSampleDataset<HrScorecardRow>({
  scenario: {
    id: "hr-scorecard",
    number: "13",
    title: "HR Scorecard",
    catalogue: "advanced",
    entry: "DataTable",
    preset: "scorecard",
  },
  mode: "eager",
  rowSchema: HrScorecardRowSchema,
  rowId: (row): string => row.id,
  defaultSize: KPIS.length,
  maxSize: KPIS.length,
  columns: [
    { id: "kpi", header: "KPI", renderer: "text", pin: "left" },
    { id: "group", header: "Group", renderer: "badge" },
    { id: "owner", header: "Owner", renderer: "avatar" },
    { id: "actual", header: "Actual", renderer: "number", format: { type: "number", maximumFractionDigits: 1 } },
    { id: "target", header: "Target", renderer: "number", format: { type: "number", maximumFractionDigits: 1 }, editable: true },
    {
      id: "index",
      header: "Index",
      renderer: "heatmap",
      format: { type: "number", maximumFractionDigits: 1 },
      aggregation: "average",
    },
    { id: "status", header: "Status", renderer: "status" },
    { id: "trend", header: "12 months", renderer: "sparkline", variant: "line" },
  ],
  generate,
  kpis,
});
