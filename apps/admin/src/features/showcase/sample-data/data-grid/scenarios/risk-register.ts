// Extra scenario E9, Risk register: risks grouped by category, scored as likelihood × impact (each 1 to 5) for a
// heat-tinted score and conditional formatting by band, with editable ratings validated to 1…5. A risk's residual
// score, after its mitigation, is never above its score.

import { z } from "zod";

import { defineSampleDataset, type SampleKpiInput } from "../toolkit/sample-dataset";
import { sampleTeam } from "../toolkit/sample-names";
import type { NonEmptyList, SampleRandom } from "../toolkit/sample-random";
import { addDays, localDateOf, SAMPLE_AS_OF_MS } from "../toolkit/sample-time";
import { recordId } from "../toolkit/sample-values";

/** The categories risks are grouped by. */
export const RISK_CATEGORIES: NonEmptyList<string> = [
  "Operational",
  "Financial",
  "Compliance",
  "Technology",
  "Supply chain",
  "People",
];
const RISKS: NonEmptyList<string> = [
  "Single supplier for packaging",
  "Monsoon flooding at the depot",
  "Payment gateway outage",
  "Key-person dependency",
  "Data retention gaps",
  "Currency swings on imports",
  "Unpatched point-of-sale terminals",
  "Late customs clearance",
  "Contract renewal lapses",
  "Warehouse fire safety",
];

/** The band a score falls in: 15 and above is high, 8 and above medium. */
export function riskBandOf(score: number): "high" | "medium" | "low" {
  if (score >= 15) {
    return "high";
  }
  return score >= 8 ? "medium" : "low";
}

const RatingSchema = z.int().min(1).max(5);

/** One risk. */
export const RiskRowSchema = z.object({
  id: z.string(),
  title: z.string(),
  category: z.string(),
  owner: z.string(),
  likelihood: RatingSchema,
  impact: RatingSchema,
  score: z.int().min(1).max(25),
  band: z.enum(["high", "medium", "low"]),
  residualScore: z.int().min(1).max(25),
  status: z.enum(["open", "mitigating", "accepted", "closed"]),
  reviewDue: z.iso.date(),
});

/** One risk. */
export type RiskRow = z.output<typeof RiskRowSchema>;

/** The risks. */
function generate(random: SampleRandom, size: number): RiskRow[] {
  const owners = sampleTeam(random.fork("owners"), 8);
  return Array.from({ length: size }, (_, index): RiskRow => {
    const likelihood = random.integer(1, 5);
    const impact = random.integer(1, 5);
    const score = likelihood * impact;
    return {
      id: recordId("RSK", index + 1, 3),
      title: random.pick(RISKS),
      category: random.pick(RISK_CATEGORIES),
      owner: random.pick(owners).fullName,
      likelihood,
      impact,
      score,
      band: riskBandOf(score),
      residualScore: random.integer(1, score),
      status: random.weighted<RiskRow["status"]>([
        { value: "open", weight: 4 },
        { value: "mitigating", weight: 4 },
        { value: "accepted", weight: 1 },
        { value: "closed", weight: 1 },
      ]),
      reviewDue: addDays(localDateOf(SAMPLE_AS_OF_MS), random.integer(-20, 90)),
    };
  });
}

/** The mean of some values; 0 for none. */
function average(values: readonly number[]): number {
  return values.length === 0 ? 0 : values.reduce((sum, value): number => sum + value, 0) / values.length;
}

/** The KPI strip: high risks, and the average score and residual score. */
function kpis(rows: readonly RiskRow[]): SampleKpiInput[] {
  return [
    {
      id: "high",
      label: "High risks",
      format: { type: "number" },
      value: { current: rows.filter((row): boolean => row.band === "high").length, polarity: "lower" },
    },
    {
      id: "averageScore",
      label: "Average score",
      format: { type: "number", maximumFractionDigits: 1 },
      value: { current: average(rows.map((row): number => row.score)), polarity: "lower" },
      source: { columnId: "score", aggregation: "average" },
    },
    {
      id: "averageResidual",
      label: "Average residual score",
      format: { type: "number", maximumFractionDigits: 1 },
      value: { current: average(rows.map((row): number => row.residualScore)), polarity: "lower" },
      source: { columnId: "residualScore", aggregation: "average" },
    },
  ];
}

/** Extra scenario E9's dataset. */
export const riskRegisterDataset = defineSampleDataset<RiskRow>({
  scenario: {
    id: "risk-register",
    number: "E9",
    title: "Risk register",
    catalogue: "extra",
    entry: "DataTable",
    preset: "scorecard",
  },
  mode: "eager",
  rowSchema: RiskRowSchema,
  rowId: (row): string => row.id,
  defaultSize: 60,
  maxSize: 500,
  columns: [
    { id: "id", header: "Risk", renderer: "text", pin: "left" },
    { id: "title", header: "Title", renderer: "text" },
    { id: "category", header: "Category", renderer: "badge" },
    { id: "owner", header: "Owner", renderer: "avatar" },
    { id: "likelihood", header: "Likelihood", renderer: "rating", variant: "numeric", editable: true },
    { id: "impact", header: "Impact", renderer: "rating", variant: "numeric", editable: true },
    { id: "score", header: "Score", renderer: "heatmap", format: { type: "number" }, aggregation: "average" },
    { id: "band", header: "Band", renderer: "status" },
    { id: "residualScore", header: "Residual", renderer: "heatmap", format: { type: "number" }, aggregation: "average" },
    { id: "status", header: "Status", renderer: "status", editable: true },
    { id: "reviewDue", header: "Review due", renderer: "date", format: { type: "localDate" } },
  ],
  generate,
  kpis,
});
