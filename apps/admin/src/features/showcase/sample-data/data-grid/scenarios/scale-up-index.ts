// Scenario 20, Scale-up Index: 12 of Malaysia's states and territories ranked by a scale-up score, with medals for
// the top three, the movement since last year, a map rail (the state code and region) and Yes / No / N/A cells for
// what each state offers growing companies. The index itself is invented: no real ranking is implied.

import { z } from "zod";

import { defineSampleDataset, type SampleKpiInput } from "../toolkit/sample-dataset";
import { MALAYSIAN_STATES } from "../toolkit/sample-places";
import type { SampleRandom } from "../toolkit/sample-random";
import { moneyBetween, SAMPLE_CURRENCY, sumMinorUnits } from "../toolkit/sample-values";

/** A check cell's three answers. */
const CheckSchema = z.enum(["yes", "no", "na"]);

/** The questions of the check columns (ours: the public page shows the cells, not their questions). */
export const SCALE_UP_CHECKS: readonly { readonly id: string; readonly label: string }[] = [
  { id: "accelerator", label: "Accelerator" },
  { id: "ventureFund", label: "State venture fund" },
  { id: "talentPass", label: "Talent pass" },
  { id: "innovationZone", label: "Innovation zone" },
];

/** The medal of a rank, for the top three. */
const MEDALS: ReadonlyMap<number, "gold" | "silver" | "bronze"> = new Map([
  [1, "gold"],
  [2, "silver"],
  [3, "bronze"],
]);

/** How many states the index ranks. */
const STATE_COUNT = 12;

/** One ranked state. Money is in sen. */
export const ScaleUpRowSchema = z.object({
  id: z.string(),
  state: z.string(),
  code: z.string(),
  region: z.string(),
  rank: z.int().min(1),
  rankChange: z.int().min(-3).max(3),
  medal: z.enum(["gold", "silver", "bronze", "none"]),
  score: z.number().min(0).max(100),
  scaleUps: z.int().min(0),
  fundingRaised: z.int().min(0),
  checks: z.record(z.string(), CheckSchema),
});

/** One ranked state. */
export type ScaleUpRow = z.output<typeof ScaleUpRowSchema>;

/** The states, ranked by score (ties broken by code). */
function generate(random: SampleRandom, size: number): ScaleUpRow[] {
  const scored = random.sample(MALAYSIAN_STATES, STATE_COUNT).map((state): Omit<ScaleUpRow, "rank" | "medal"> => ({
    id: state.code,
    state: state.name,
    code: state.code,
    region: state.region,
    rankChange: random.integer(-3, 3),
    score: random.decimal(35, 95, 1),
    scaleUps: random.integer(4, 160),
    fundingRaised: moneyBetween(random, 2_000_000, 180_000_000),
    checks: Object.fromEntries(
      SCALE_UP_CHECKS.map((check): [string, z.output<typeof CheckSchema>] => [
        check.id,
        random.weighted<z.output<typeof CheckSchema>>([
          { value: "yes", weight: 5 },
          { value: "no", weight: 3 },
          { value: "na", weight: 1 },
        ]),
      ]),
    ),
  }));
  // Two stable sorts: by code, then by score, so equal scores keep the order of their codes.
  const ranked = scored
    .toSorted((left, right): number => left.code.localeCompare(right.code))
    .toSorted((left, right): number => right.score - left.score);
  return ranked
    .map((state, index): ScaleUpRow => ({ ...state, rank: index + 1, medal: MEDALS.get(index + 1) ?? "none" }))
    .slice(0, size);
}

/** The strip: scale-ups and funding across the states shown. */
function kpis(rows: readonly ScaleUpRow[]): SampleKpiInput[] {
  return [
    {
      id: "scaleUps",
      label: "Scale-ups",
      format: { type: "number" },
      value: { current: rows.reduce((sum, row): number => sum + row.scaleUps, 0) },
      source: { columnId: "scaleUps", aggregation: "sum" },
    },
    {
      id: "funding",
      label: "Funding raised",
      format: { type: "currency", currency: SAMPLE_CURRENCY },
      value: { current: sumMinorUnits(rows.map((row): number => row.fundingRaised)) },
      source: { columnId: "fundingRaised", aggregation: "sum" },
    },
  ];
}

/** Scenario 20's dataset. */
export const scaleUpIndexDataset = defineSampleDataset<ScaleUpRow>({
  scenario: {
    id: "scale-up-index",
    number: "20",
    title: "Scale-up Index",
    catalogue: "advanced",
    entry: "DataTable",
    preset: "scorecard",
  },
  mode: "eager",
  rowSchema: ScaleUpRowSchema,
  rowId: (row): string => row.id,
  defaultSize: STATE_COUNT,
  maxSize: STATE_COUNT,
  columns: [
    { id: "rank", header: "Rank", renderer: "number", planned: "rank", format: { type: "number" }, pin: "left" },
    { id: "medal", header: "Medal", renderer: "badge", planned: "rank" },
    { id: "state", header: "State", renderer: "avatar" },
    { id: "region", header: "Region", renderer: "badge" },
    { id: "rankChange", header: "Movement", renderer: "trend", format: { type: "number", signDisplay: "exceptZero" } },
    { id: "score", header: "Score", renderer: "progress", variant: "bar", format: { type: "number", maximumFractionDigits: 1 } },
    { id: "scaleUps", header: "Scale-ups", renderer: "number", format: { type: "number" }, aggregation: "sum" },
    {
      id: "fundingRaised",
      header: "Funding raised",
      renderer: "currency",
      format: { type: "currency", currency: SAMPLE_CURRENCY, notation: "compact" },
      aggregation: "sum",
    },
    { id: "checks", header: "Offers", renderer: "badge", planned: "check", repeat: "SCALE_UP_CHECKS" },
  ],
  generate,
  kpis,
});
