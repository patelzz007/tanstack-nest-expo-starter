// Scenario 25, Brand Scorecard: a transposed grid. The rows are metrics and the brands are columns (`values` maps each
// brand id to the metric's latest value), each brand under its mark. `monthly` holds each brand's twelve monthly values
// for the range band in its header, and `portfolioAverage` is what the heat colour is measured against. A metric's
// own `format` says how its row is written; "lower" polarity metrics are better when smaller.

import { z } from "zod";

import { defineSampleDataset, type SampleKpiInput } from "../toolkit/sample-dataset";
import { COMPANY_WORDS } from "../toolkit/sample-names";
import type { SampleRandom } from "../toolkit/sample-random";
import { ringgit, sampleSeries } from "../toolkit/sample-values";

/** A brand column: its id, its name and its two-letter mark. */
export interface BrandColumn {
  readonly id: string;
  readonly name: string;
  readonly mark: string;
}

/** The brand columns: eight invented brands, the same whatever the seed. */
export const BRAND_SCORECARD_BRANDS: readonly BrandColumn[] = COMPANY_WORDS.slice(0, 8).map((name, index): BrandColumn => ({
  id: `b${String(index + 1)}`,
  name,
  mark: name.slice(0, 2).toUpperCase(),
}));

/** One metric: how its values are drawn and written. */
interface MetricDefinition {
  readonly id: string;
  readonly label: string;
  readonly format: "percentage" | "number" | "currency";
  readonly polarity: "higher" | "lower";
  readonly min: number;
  readonly max: number;
  readonly decimals: number;
}

const METRICS: readonly MetricDefinition[] = [
  { id: "awareness", label: "Aided awareness", format: "percentage", polarity: "higher", min: 20, max: 95, decimals: 1 },
  { id: "consideration", label: "Consideration", format: "percentage", polarity: "higher", min: 10, max: 70, decimals: 1 },
  { id: "preference", label: "Preference", format: "percentage", polarity: "higher", min: 5, max: 45, decimals: 1 },
  { id: "nps", label: "Net promoter score", format: "number", polarity: "higher", min: -20, max: 70, decimals: 0 },
  { id: "shareOfVoice", label: "Share of voice", format: "percentage", polarity: "higher", min: 2, max: 30, decimals: 1 },
  {
    id: "revenue",
    label: "Revenue (sen)",
    format: "currency",
    polarity: "higher",
    min: ringgit(400_000),
    max: ringgit(9_000_000),
    decimals: 0,
  },
  { id: "priceIndex", label: "Price index", format: "number", polarity: "lower", min: 85, max: 125, decimals: 0 },
  { id: "distribution", label: "Weighted distribution", format: "percentage", polarity: "higher", min: 30, max: 98, decimals: 1 },
  { id: "repeatRate", label: "Repeat purchase", format: "percentage", polarity: "higher", min: 15, max: 60, decimals: 1 },
  { id: "complaints", label: "Complaints per 10,000 units", format: "number", polarity: "lower", min: 1, max: 25, decimals: 1 },
];

/** One metric row. `values` and `monthly` are keyed by brand id; `revenue`'s values are whole sen. */
export const BrandScorecardRowSchema = z.object({
  id: z.string(),
  metric: z.string(),
  format: z.enum(["percentage", "number", "currency"]),
  polarity: z.enum(["higher", "lower"]),
  values: z.record(z.string(), z.number()),
  monthly: z.record(z.string(), z.array(z.number()).length(12)),
  portfolioAverage: z.number(),
  leader: z.string(),
});

/** One metric row. */
export type BrandScorecardRow = z.output<typeof BrandScorecardRowSchema>;

/** A metric row: twelve months per brand, the latest month as the value, and the portfolio's average. */
function rowOf(random: SampleRandom, metric: MetricDefinition): BrandScorecardRow {
  const span = metric.max - metric.min;
  const monthly = BRAND_SCORECARD_BRANDS.map((brand): [string, number[]] => [
    brand.id,
    sampleSeries(random, {
      length: 12,
      start: metric.min + random.next() * span,
      volatility: span * 0.06,
      min: metric.min,
      max: metric.max,
      decimals: metric.decimals,
    }),
  ]);
  const values = monthly.map(([brand, series]): [string, number] => [brand, series[series.length - 1]]);
  const average = values.reduce((sum, [, value]): number => sum + value, 0) / values.length;
  const sign = metric.polarity === "higher" ? 1 : -1;
  const [leader] = values.reduce(([bestBrand, bestValue], [brand, value]): [string, number] =>
    (value - bestValue) * sign > 0 ? [brand, value] : [bestBrand, bestValue],
  );
  return {
    id: metric.id,
    metric: metric.label,
    format: metric.format,
    polarity: metric.polarity,
    values: Object.fromEntries(values),
    monthly: Object.fromEntries(monthly),
    portfolioAverage: Math.round(average * 10 ** metric.decimals) / 10 ** metric.decimals,
    leader,
  };
}

/** The metric rows. */
function generate(random: SampleRandom, size: number): BrandScorecardRow[] {
  return METRICS.slice(0, size).map((metric): BrandScorecardRow => rowOf(random, metric));
}

/** The header strip: how many metrics each brand leads, for the brand that leads most. */
function kpis(rows: readonly BrandScorecardRow[]): SampleKpiInput[] {
  const leads = BRAND_SCORECARD_BRANDS.map((brand): number => rows.filter((row): boolean => row.leader === brand.id).length);
  return [
    {
      id: "metrics",
      label: "Metrics",
      format: { type: "number" },
      value: { current: rows.length },
      source: { columnId: "portfolioAverage", aggregation: "count" },
    },
    {
      id: "mostLeads",
      label: "Most metrics led by one brand",
      format: { type: "number" },
      value: { current: Math.max(0, ...leads) },
    },
  ];
}

/** Scenario 25's dataset. */
export const brandScorecardDataset = defineSampleDataset<BrandScorecardRow>({
  scenario: {
    id: "brand-scorecard",
    number: "25",
    title: "Brand Scorecard",
    catalogue: "advanced",
    entry: "DataTable",
    preset: "scorecard",
  },
  mode: "eager",
  rowSchema: BrandScorecardRowSchema,
  rowId: (row): string => row.id,
  defaultSize: METRICS.length,
  maxSize: METRICS.length,
  columns: [
    { id: "metric", header: "Metric", renderer: "text", pin: "left" },
    { id: "values", header: "Brand", renderer: "heatmap", repeat: "BRAND_SCORECARD_BRANDS" },
    {
      id: "monthly",
      header: "Monthly range",
      renderer: "sparkline",
      variant: "area",
      planned: "sparkline:range-band",
      repeat: "BRAND_SCORECARD_BRANDS",
    },
    { id: "portfolioAverage", header: "Portfolio", renderer: "number", format: { type: "number", maximumFractionDigits: 1 } },
    { id: "leader", header: "Leader", renderer: "badge" },
  ],
  generate,
  kpis,
});
