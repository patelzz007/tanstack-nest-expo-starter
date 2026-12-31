// Scenario 11, Factory Scorecard: 26 supplying factories ranked by spend, with their movement since the last ranking,
// on-time-in-full on one shared lane against a common goal, and the next-buy call with the reason for it. The call
// follows the OTIF band a factory is in, and the bands are dealt in turn, so every call appears.

import { z } from "zod";

import { defineSampleDataset, type SampleKpiInput } from "../toolkit/sample-dataset";
import { companyName } from "../toolkit/sample-names";
import { APAC_MARKETS } from "../toolkit/sample-places";
import type { SampleRandom } from "../toolkit/sample-random";
import { moneyBetween, SAMPLE_CURRENCY, sumMinorUnits } from "../toolkit/sample-values";

/** The public description's count of factories. */
export const FACTORY_COUNT = 26;
/** The shared OTIF goal, in percent. */
export const FACTORY_OTIF_GOAL = 95;

const CallSchema = z.enum(["Increase", "Hold", "Reduce", "Exit"]);

/** The OTIF bands, each with its call and the reason the call gives. */
const BANDS: readonly {
  readonly call: z.output<typeof CallSchema>;
  readonly min: number;
  readonly max: number;
  readonly reason: string;
}[] = [
  { call: "Increase", min: 96, max: 99.9, reason: "Above goal and steady: give it more of the next buy." },
  { call: "Hold", min: 92, max: 95.9, reason: "Close to goal: keep the share while it recovers." },
  { call: "Reduce", min: 85, max: 91.9, reason: "Below goal for the quarter: move part of the buy." },
  { call: "Exit", min: 70, max: 84.9, reason: "Far below goal: plan the exit with sourcing." },
];

/** One factory. Spend is in sen. */
export const FactoryRowSchema = z.object({
  id: z.string(),
  factory: z.string(),
  country: z.string(),
  category: z.enum(["Textiles", "Packaging", "Electronics", "Furniture", "Ceramics"]),
  spend: z.int().positive(),
  rank: z.int().min(1),
  previousRank: z.int().min(1),
  rankChange: z.int(),
  otif: z.number().min(0).max(100),
  otifGoal: z.number(),
  call: CallSchema,
  callReason: z.string(),
});

/** One factory. */
export type FactoryRow = z.output<typeof FactoryRowSchema>;

/** Last ranking's ranks: today's, with a few neighbours swapped. */
function previousRanks(random: SampleRandom, count: number): number[] {
  const ranks = Array.from({ length: count }, (_, index): number => index + 1);
  for (let swap = 0; swap < count; swap += 1) {
    const at = random.integer(0, count - 2);
    const held = ranks[at];
    ranks[at] = ranks[at + 1];
    ranks[at + 1] = held;
  }
  return ranks;
}

/** The factories, ranked by spend. */
function generate(random: SampleRandom, size: number): FactoryRow[] {
  const drafted = Array.from({ length: size }, (_, index): Omit<FactoryRow, "rank" | "previousRank" | "rankChange"> => {
    const band = BANDS[index % BANDS.length];
    return {
      id: `FAC-${String(index + 1).padStart(3, "0")}`,
      factory: companyName(random),
      country: random.pick(APAC_MARKETS).name,
      category: random.pick(FactoryRowSchema.shape.category.options),
      spend: moneyBetween(random, 200_000, 9_000_000),
      otif: random.decimal(band.min, band.max, 1),
      otifGoal: FACTORY_OTIF_GOAL,
      call: band.call,
      callReason: band.reason,
    };
  });
  const ranked = drafted.toSorted((left, right): number => right.spend - left.spend);
  const previous = previousRanks(random, Math.max(2, ranked.length));
  return ranked.map((row, index): FactoryRow => ({
    ...row,
    rank: index + 1,
    previousRank: previous[index],
    rankChange: previous[index] - (index + 1),
  }));
}

/** The mean of some numbers, or 0 for none (a view filtered to nothing). */
function averageOf(values: readonly number[]): number {
  return values.length === 0 ? 0 : values.reduce((sum, value): number => sum + value, 0) / values.length;
}

/** Total spend, average OTIF, and the factories below the goal. */
function kpis(rows: readonly FactoryRow[]): SampleKpiInput[] {
  return [
    {
      id: "spend",
      label: "Spend",
      format: { type: "currency", currency: SAMPLE_CURRENCY },
      value: { current: sumMinorUnits(rows.map((row): number => row.spend)), polarity: "neutral" },
      source: { columnId: "spend", aggregation: "sum" },
    },
    {
      id: "otif",
      label: "Average OTIF",
      format: { type: "percentage" },
      value: { current: averageOf(rows.map((row): number => row.otif)), target: FACTORY_OTIF_GOAL },
      source: { columnId: "otif", aggregation: "average" },
    },
    {
      id: "below-goal",
      label: "Below goal",
      format: { type: "number" },
      value: { current: rows.filter((row): boolean => row.otif < FACTORY_OTIF_GOAL).length, polarity: "lower" },
    },
  ];
}

/** Scenario 11's dataset. */
export const factoryScorecardDataset = defineSampleDataset<FactoryRow>({
  scenario: {
    id: "factory-scorecard",
    number: "11",
    title: "Factory Scorecard",
    catalogue: "advanced",
    entry: "DataTable",
    preset: "scorecard",
  },
  mode: "eager",
  rowSchema: FactoryRowSchema,
  rowId: (row): string => row.id,
  defaultSize: FACTORY_COUNT,
  maxSize: 200,
  columns: [
    { id: "rank", header: "Rank", renderer: "number", planned: "rank", format: { type: "number" }, pin: "left" },
    { id: "rankChange", header: "Move", renderer: "trend", format: { type: "number" } },
    { id: "factory", header: "Factory", renderer: "text", pin: "left" },
    { id: "country", header: "Country", renderer: "text" },
    { id: "category", header: "Category", renderer: "badge" },
    {
      id: "spend",
      header: "Spend",
      renderer: "currency",
      format: { type: "currency", currency: SAMPLE_CURRENCY },
      aggregation: "sum",
    },
    {
      id: "otif",
      header: "OTIF",
      renderer: "bar",
      variant: "value",
      planned: "bar:bullet",
      format: { type: "percentage" },
      aggregation: "average",
    },
    { id: "call", header: "Next buy", renderer: "badge" },
    { id: "callReason", header: "Why", renderer: "text" },
  ],
  generate,
  kpis,
});
