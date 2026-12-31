// Scenario 21, Sales to Target: each sales territory (one of Malaysia's states, under its region's rail) with actual,
// target, variance and a heat-filled attainment for December, the last three months and the year to date, plus a
// strip of each month's attainment. The grand total pinned at the bottom is the KPI strip's totals.

import { z } from "zod";

import { defineSampleDataset, type SampleColumnHintInput, type SampleKpiInput } from "../toolkit/sample-dataset";
import { sampleTeam } from "../toolkit/sample-names";
import { MALAYSIAN_STATES } from "../toolkit/sample-places";
import type { SampleRandom } from "../toolkit/sample-random";
import { SAMPLE_MONTHS } from "../toolkit/sample-time";
import { percentOf, roundMoneyBetween, SAMPLE_CURRENCY, sumMinorUnits } from "../toolkit/sample-values";

/** The month columns of the attainment strip (`2026-01` …). */
export const SALES_TO_TARGET_MONTHS: readonly string[] = SAMPLE_MONTHS.map((month): string => month.id);
/** How many months "the last three months" spans. */
const QUARTER_MONTHS = 3;
/** The format of every money column and tile. */
const MONEY = { type: "currency", currency: SAMPLE_CURRENCY } satisfies NonNullable<SampleColumnHintInput["format"]>;

/** One territory. Money is in sen; attainment is actual as a percentage of target. */
export const SalesToTargetRowSchema = z.object({
  id: z.string(),
  territory: z.string(),
  region: z.string(),
  rep: z.string(),
  monthActual: z.int().min(0),
  monthTarget: z.int().positive(),
  monthVariance: z.int(),
  monthAttainment: z.number().min(0),
  quarterActual: z.int().min(0),
  quarterTarget: z.int().positive(),
  quarterVariance: z.int(),
  quarterAttainment: z.number().min(0),
  ytdActual: z.int().min(0),
  ytdTarget: z.int().positive(),
  ytdVariance: z.int(),
  ytdAttainment: z.number().min(0),
  monthlyAttainment: z.record(z.string(), z.number().min(0)),
});

/** One territory. */
export type SalesToTargetRow = z.output<typeof SalesToTargetRowSchema>;

/** Actual, target, variance and attainment of a span of months. */
function spanOf(actuals: readonly number[], targets: readonly number[]): readonly [number, number, number, number] {
  const actual = sumMinorUnits(actuals);
  const target = sumMinorUnits(targets);
  return [actual, target, actual - target, percentOf(actual, target)];
}

/** The territories, region by region. */
function generate(random: SampleRandom, size: number): SalesToTargetRow[] {
  const reps = sampleTeam(random.fork("reps"), MALAYSIAN_STATES.length);
  return MALAYSIAN_STATES.map((state, index): SalesToTargetRow => {
    const targets = SALES_TO_TARGET_MONTHS.map((): number => roundMoneyBetween(random, 60_000, 900_000));
    const actuals = targets.map((target): number => Math.round(target * random.decimal(0.72, 1.24, 3)));
    const [monthActual, monthTarget, monthVariance, monthAttainment] = spanOf(actuals.slice(-1), targets.slice(-1));
    const [quarterActual, quarterTarget, quarterVariance, quarterAttainment] = spanOf(
      actuals.slice(-QUARTER_MONTHS),
      targets.slice(-QUARTER_MONTHS),
    );
    const [ytdActual, ytdTarget, ytdVariance, ytdAttainment] = spanOf(actuals, targets);
    return {
      id: state.code,
      territory: state.name,
      region: state.region,
      rep: reps[index].fullName,
      monthActual,
      monthTarget,
      monthVariance,
      monthAttainment,
      quarterActual,
      quarterTarget,
      quarterVariance,
      quarterAttainment,
      ytdActual,
      ytdTarget,
      ytdVariance,
      ytdAttainment,
      monthlyAttainment: Object.fromEntries(
        SALES_TO_TARGET_MONTHS.map((month, monthIndex): [string, number] => [
          month,
          percentOf(actuals[monthIndex], targets[monthIndex]),
        ]),
      ),
    };
  }).slice(0, size);
}

/** The grand total: year-to-date actual, target and variance of the territories shown, and their attainment. */
function kpis(rows: readonly SalesToTargetRow[]): SampleKpiInput[] {
  const actual = sumMinorUnits(rows.map((row): number => row.ytdActual));
  const target = sumMinorUnits(rows.map((row): number => row.ytdTarget));
  return [
    {
      id: "ytdActual",
      label: "Actual, year to date",
      format: MONEY,
      value: { current: actual, target },
      source: { columnId: "ytdActual", aggregation: "sum" },
    },
    {
      id: "ytdTarget",
      label: "Target, year to date",
      format: MONEY,
      value: { current: target, polarity: "neutral" },
      source: { columnId: "ytdTarget", aggregation: "sum" },
    },
    {
      id: "ytdVariance",
      label: "Variance",
      format: MONEY,
      value: { current: sumMinorUnits(rows.map((row): number => row.ytdVariance)) },
      source: { columnId: "ytdVariance", aggregation: "sum" },
    },
    {
      id: "ytdAttainment",
      label: "Attainment",
      format: { type: "percentage" },
      value: { current: percentOf(actual, target), target: 100 },
    },
  ];
}

/** The columns of one span: actual, target, variance and attainment. */
function spanColumns(prefix: "month" | "quarter" | "ytd", label: string): SampleColumnHintInput[] {
  return [
    { id: `${prefix}Actual`, header: `${label} actual`, renderer: "currency", format: MONEY, aggregation: "sum" },
    { id: `${prefix}Target`, header: `${label} target`, renderer: "currency", format: MONEY, aggregation: "sum" },
    {
      id: `${prefix}Variance`,
      header: `${label} variance`,
      renderer: "currency",
      format: { ...MONEY, signDisplay: "exceptZero" },
      aggregation: "sum",
    },
    { id: `${prefix}Attainment`, header: `${label} %`, renderer: "heatmap", format: { type: "percentage" } },
  ];
}

/** Scenario 21's dataset. */
export const salesToTargetDataset = defineSampleDataset<SalesToTargetRow>({
  scenario: {
    id: "sales-to-target",
    number: "21",
    title: "Sales to Target",
    catalogue: "advanced",
    entry: "DataTable",
    preset: "financial",
  },
  mode: "eager",
  rowSchema: SalesToTargetRowSchema,
  rowId: (row): string => row.id,
  defaultSize: MALAYSIAN_STATES.length,
  maxSize: MALAYSIAN_STATES.length,
  columns: [
    { id: "territory", header: "Territory", renderer: "text", pin: "left" },
    { id: "region", header: "Region", renderer: "badge" },
    { id: "rep", header: "Rep", renderer: "avatar" },
    ...spanColumns("month", "December"),
    ...spanColumns("quarter", "Oct–Dec"),
    ...spanColumns("ytd", "Year to date"),
    {
      id: "monthlyAttainment",
      header: "Monthly attainment",
      renderer: "heatmap",
      planned: "strip",
      format: { type: "percentage" },
      repeat: "SALES_TO_TARGET_MONTHS",
    },
  ],
  generate,
  kpis,
});
