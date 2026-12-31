// Scenario 14, Strategy Scorecard: a balanced scorecard of 4 perspectives, 9 objectives and 30 KPIs as a three-level
// tree. Every child carries a whole-number weight, and the weights under one parent (and of the perspectives) add up
// to 100 %, so the weighted roll-up and the "weights total 100 %" flag have something true to check. A row's score is
// 0–100; a parent's is the weighted average of its children's.

import { z } from "zod";

import { defineSampleDataset, type SampleKpiInput } from "../toolkit/sample-dataset";
import { sampleTeam } from "../toolkit/sample-names";
import type { SampleRandom } from "../toolkit/sample-random";
import { sampleSeries } from "../toolkit/sample-values";

/** The perspectives, and the objectives under each (3, 2, 2 and 2: nine in all). */
const PERSPECTIVES: readonly { readonly name: string; readonly objectives: readonly string[] }[] = [
  { name: "Financial", objectives: ["Grow recurring revenue", "Improve gross margin", "Control operating cost"] },
  { name: "Customer", objectives: ["Win new segments", "Raise loyalty"] },
  { name: "Internal process", objectives: ["Ship faster", "Run reliable operations"] },
  { name: "Learning and growth", objectives: ["Build critical skills", "Strengthen culture"] },
];

/** How many KPIs each objective has, in order: 30 in all. */
const KPIS_PER_OBJECTIVE: readonly number[] = [4, 3, 3, 4, 3, 3, 4, 3, 3];

/** KPI names; the public page gives only their count, so these are ours. */
const KPI_NAMES: readonly string[] = [
  "Recurring revenue",
  "Net revenue retention",
  "Average deal size",
  "Upsell rate",
  "Gross margin",
  "Discount leakage",
  "Cost to serve",
  "Opex to revenue",
  "Vendor savings",
  "Budget accuracy",
  "New segment wins",
  "Pipeline coverage",
  "Win rate",
  "Trial conversion",
  "Net promoter score",
  "Churn",
  "Repeat purchase",
  "Release frequency",
  "Lead time",
  "Change failure rate",
  "Service uptime",
  "Incident recovery time",
  "Order accuracy",
  "On-time delivery",
  "Certified engineers",
  "Training completion",
  "Internal promotions",
  "Engagement score",
  "Regretted attrition",
  "Values survey",
];

/** How a KPI is scored. */
const ScoringSchema = z.enum(["Linear", "Threshold", "Binary"]);

/** One node of the tree. `weight` is its share of its parent (of the whole, for a perspective), in whole percent. */
export const StrategyScorecardRowSchema = z.object({
  id: z.string(),
  parentId: z.string().nullable(),
  depth: z.int().min(0).max(2),
  kind: z.enum(["perspective", "objective", "kpi"]),
  name: z.string(),
  owner: z.string(),
  weight: z.int().min(1).max(100),
  score: z.number().min(0).max(100),
  status: z.enum(["on-track", "at-risk", "off-track"]),
  monthlyChange: z.number().min(-15).max(15),
  history: z.array(z.number().min(0).max(100)).length(12),
  scoring: ScoringSchema.nullable(),
  offTrackKpis: z.int().min(0),
});

/** One node. */
export type StrategyScorecardRow = z.output<typeof StrategyScorecardRowSchema>;

/** `count` whole-number weights that add up to 100. */
function weightsOf(random: SampleRandom, count: number): number[] {
  const draws = Array.from({ length: count }, (): number => random.integer(2, 10));
  const total = draws.reduce((sum, draw): number => sum + draw, 0);
  const weights = draws.map((draw): number => Math.max(1, Math.floor((draw / total) * 100)));
  const rest = 100 - weights.reduce((sum, weight): number => sum + weight, 0);
  return weights.map((weight, index): number => (index === 0 ? weight + rest : weight));
}

/** The status a score reads as. */
function statusOf(score: number): StrategyScorecardRow["status"] {
  if (score >= 75) {
    return "on-track";
  }
  return score >= 55 ? "at-risk" : "off-track";
}

/** The weighted average of children's scores, to one decimal. */
function rollUp(children: readonly StrategyScorecardRow[]): number {
  return Math.round(children.reduce((sum, child): number => sum + child.weight * child.score, 0) / 10) / 10;
}

/** The tree, parents before their children. */
function generate(random: SampleRandom, size: number): StrategyScorecardRow[] {
  const owners = sampleTeam(random.fork("owners"), 10);
  const rows: StrategyScorecardRow[] = [];
  const perspectiveWeights = weightsOf(random, PERSPECTIVES.length);
  let objectivePosition = 0;
  let kpiPosition = 0;
  PERSPECTIVES.forEach((perspective, perspectiveIndex): void => {
    const perspectiveId = `P${String(perspectiveIndex + 1)}`;
    const objectiveWeights = weightsOf(random, perspective.objectives.length);
    const objectives: StrategyScorecardRow[] = [];
    const objectiveKpis: StrategyScorecardRow[][] = [];
    perspective.objectives.forEach((objective, objectiveIndex): void => {
      const objectiveId = `${perspectiveId}.O${String(objectiveIndex + 1)}`;
      const count = KPIS_PER_OBJECTIVE[objectivePosition];
      objectivePosition += 1;
      const kpiWeights = weightsOf(random, count);
      const children = kpiWeights.map((weight, kpiIndex): StrategyScorecardRow => {
        const score = random.decimal(30, 100, 1);
        const name = KPI_NAMES[kpiPosition];
        kpiPosition += 1;
        return {
          id: `${objectiveId}.K${String(kpiIndex + 1)}`,
          parentId: objectiveId,
          depth: 2,
          kind: "kpi",
          name,
          owner: random.pick(owners).fullName,
          weight,
          score,
          status: statusOf(score),
          monthlyChange: random.decimal(-12, 12, 1),
          history: sampleSeries(random, { length: 12, start: score, volatility: 8, min: 0, max: 100 }),
          scoring: random.pick(ScoringSchema.options),
          offTrackKpis: statusOf(score) === "off-track" ? 1 : 0,
        };
      });
      const score = rollUp(children);
      objectives.push({
        id: objectiveId,
        parentId: perspectiveId,
        depth: 1,
        kind: "objective",
        name: objective,
        owner: random.pick(owners).fullName,
        weight: objectiveWeights[objectiveIndex],
        score,
        status: statusOf(score),
        monthlyChange: random.decimal(-8, 8, 1),
        history: sampleSeries(random, { length: 12, start: score, volatility: 5, min: 0, max: 100 }),
        scoring: null,
        offTrackKpis: children.reduce((sum, kpi): number => sum + kpi.offTrackKpis, 0),
      });
      objectiveKpis.push(children);
    });
    const score = rollUp(objectives);
    rows.push({
      id: perspectiveId,
      parentId: null,
      depth: 0,
      kind: "perspective",
      name: perspective.name,
      owner: random.pick(owners).fullName,
      weight: perspectiveWeights[perspectiveIndex],
      score,
      status: statusOf(score),
      monthlyChange: random.decimal(-5, 5, 1),
      history: sampleSeries(random, { length: 12, start: score, volatility: 3, min: 0, max: 100 }),
      scoring: null,
      offTrackKpis: objectives.reduce((sum, objective): number => sum + objective.offTrackKpis, 0),
    });
    objectives.forEach((objective, index): void => {
      rows.push(objective, ...objectiveKpis[index]);
    });
  });
  return rows.slice(0, size);
}

/** The strip: the weighted overall score, the KPIs off track, and the KPI count. */
function kpis(rows: readonly StrategyScorecardRow[]): SampleKpiInput[] {
  const perspectives = rows.filter((row): boolean => row.kind === "perspective");
  return [
    {
      id: "overall",
      label: "Overall score",
      format: { type: "number", maximumFractionDigits: 1 },
      value: { current: rollUp(perspectives), target: 75 },
    },
    {
      id: "offTrack",
      label: "KPIs off track",
      format: { type: "number" },
      value: { current: perspectives.reduce((sum, row): number => sum + row.offTrackKpis, 0), polarity: "lower" },
    },
    {
      id: "kpis",
      label: "KPIs",
      format: { type: "number" },
      value: { current: rows.filter((row): boolean => row.kind === "kpi").length },
    },
  ];
}

/** The number of rows: 4 perspectives, 9 objectives and 30 KPIs. */
const ROW_COUNT = 43;

/** Scenario 14's dataset. */
export const strategyScorecardDataset = defineSampleDataset<StrategyScorecardRow>({
  scenario: {
    id: "strategy-scorecard",
    number: "14",
    title: "Strategy Scorecard",
    catalogue: "advanced",
    entry: "DataTable",
    preset: "scorecard",
  },
  mode: "eager",
  rowSchema: StrategyScorecardRowSchema,
  rowId: (row): string => row.id,
  defaultSize: ROW_COUNT,
  maxSize: ROW_COUNT,
  columns: [
    { id: "name", header: "Perspective, objective or KPI", renderer: "text", pin: "left" },
    { id: "owner", header: "Owner", renderer: "avatar" },
    {
      id: "weight",
      header: "Weight",
      renderer: "percentage",
      format: { type: "percentage", maximumFractionDigits: 0 },
      editable: true,
    },
    {
      id: "score",
      header: "Score",
      renderer: "progress",
      variant: "bar",
      format: { type: "number", maximumFractionDigits: 1 },
      aggregation: "weightedAverage",
    },
    { id: "status", header: "Status", renderer: "status" },
    {
      id: "monthlyChange",
      header: "Change this month",
      renderer: "bar",
      variant: "diverging",
      format: { type: "number", maximumFractionDigits: 1 },
    },
    { id: "history", header: "12 months", renderer: "sparkline", variant: "bars", planned: "sparkline:dot-matrix" },
    { id: "scoring", header: "Scoring", renderer: "badge", editable: true },
    { id: "offTrackKpis", header: "Off track", renderer: "number", format: { type: "number" }, aggregation: "sum" },
  ],
  generate,
  kpis,
});
