// Extra scenario E4, Revenue analytics: a pivot-ready fact table, one row per month × segment × region × channel, with
// this year's revenue, last year's and a forecast, all in sen. `pivoting()` turns periods into columns and segments
// into rows; totals and the KPI strip roll the facts up.

import { z } from "zod";

import { defineSampleDataset, type SampleKpiInput } from "../toolkit/sample-dataset";
import { MALAYSIAN_REGIONS } from "../toolkit/sample-places";
import type { SampleRandom } from "../toolkit/sample-random";
import { SAMPLE_MONTHS } from "../toolkit/sample-time";
import { moneyBetween, percentOf, recordId, SAMPLE_CURRENCY, sumMinorUnits } from "../toolkit/sample-values";

/** The segments, pivot rows. */
export const REVENUE_SEGMENTS: readonly string[] = ["Enterprise", "SME", "Consumer"];
/** The sales channels. */
export const REVENUE_CHANNELS: readonly string[] = ["Online", "Retail"];
/** Every combination: 12 months × 3 segments × 5 regions × 2 channels. */
const FACT_COUNT = SAMPLE_MONTHS.length * REVENUE_SEGMENTS.length * MALAYSIAN_REGIONS.length * REVENUE_CHANNELS.length;

/** One fact. Money is in sen; `growth` is the change on last year, in percent. */
export const RevenueFactSchema = z.object({
  id: z.string(),
  period: z.string().regex(/^2026-\d{2}$/u),
  periodLabel: z.string(),
  quarter: z.enum(["Q1", "Q2", "Q3", "Q4"]),
  segment: z.string(),
  region: z.string(),
  channel: z.string(),
  revenue: z.int().min(0),
  priorYearRevenue: z.int().min(0),
  forecast: z.int().min(0),
  growth: z.number(),
});

/** One fact. */
export type RevenueFact = z.output<typeof RevenueFactSchema>;

const QUARTERS: readonly RevenueFact["quarter"][] = ["Q1", "Q2", "Q3", "Q4"];

/** The first `size` facts, in month, segment, region and channel order. */
function generate(random: SampleRandom, size: number): RevenueFact[] {
  const facts: RevenueFact[] = [];
  SAMPLE_MONTHS.forEach((month, monthIndex): void => {
    for (const segment of REVENUE_SEGMENTS) {
      for (const region of MALAYSIAN_REGIONS) {
        for (const channel of REVENUE_CHANNELS) {
          const priorYearRevenue = moneyBetween(random, 20_000, 400_000);
          const revenue = Math.round(priorYearRevenue * random.decimal(0.75, 1.4, 3));
          facts.push({
            id: recordId("REV", facts.length + 1, 4),
            period: month.id,
            periodLabel: month.label,
            quarter: QUARTERS[Math.floor(monthIndex / 3)],
            segment,
            region,
            channel,
            revenue,
            priorYearRevenue,
            forecast: Math.round(revenue * random.decimal(0.9, 1.15, 3)),
            growth: percentOf(revenue - priorYearRevenue, priorYearRevenue),
          });
        }
      }
    }
  });
  return facts.slice(0, size);
}

/** The KPI strip: revenue, last year's and the growth between them. */
function kpis(rows: readonly RevenueFact[]): SampleKpiInput[] {
  const revenue = sumMinorUnits(rows.map((row): number => row.revenue));
  const prior = sumMinorUnits(rows.map((row): number => row.priorYearRevenue));
  return [
    {
      id: "revenue",
      label: "Revenue",
      format: { type: "currency", currency: SAMPLE_CURRENCY, notation: "compact" },
      value: { current: revenue, previous: prior },
      source: { columnId: "revenue", aggregation: "sum" },
    },
    {
      id: "priorYearRevenue",
      label: "Last year",
      format: { type: "currency", currency: SAMPLE_CURRENCY, notation: "compact" },
      value: { current: prior },
      source: { columnId: "priorYearRevenue", aggregation: "sum" },
    },
    {
      id: "forecast",
      label: "Forecast",
      format: { type: "currency", currency: SAMPLE_CURRENCY, notation: "compact" },
      value: { current: sumMinorUnits(rows.map((row): number => row.forecast)) },
      source: { columnId: "forecast", aggregation: "sum" },
    },
    {
      id: "growth",
      label: "Growth on last year",
      format: { type: "percentage" },
      value: { current: percentOf(revenue - prior, prior) },
    },
  ];
}

/** Extra scenario E4's dataset. */
export const revenueAnalyticsDataset = defineSampleDataset<RevenueFact>({
  scenario: {
    id: "revenue-analytics",
    number: "E4",
    title: "Revenue analytics",
    catalogue: "extra",
    entry: "DataTable",
    preset: "financial",
  },
  mode: "eager",
  rowSchema: RevenueFactSchema,
  rowId: (row): string => row.id,
  defaultSize: FACT_COUNT,
  maxSize: FACT_COUNT,
  columns: [
    { id: "period", header: "Month", renderer: "text" },
    { id: "quarter", header: "Quarter", renderer: "text" },
    { id: "segment", header: "Segment", renderer: "badge" },
    { id: "region", header: "Region", renderer: "text" },
    { id: "channel", header: "Channel", renderer: "badge" },
    {
      id: "revenue",
      header: "Revenue",
      renderer: "currency",
      format: { type: "currency", currency: SAMPLE_CURRENCY },
      aggregation: "sum",
    },
    {
      id: "priorYearRevenue",
      header: "Last year",
      renderer: "currency",
      format: { type: "currency", currency: SAMPLE_CURRENCY },
      aggregation: "sum",
    },
    {
      id: "forecast",
      header: "Forecast",
      renderer: "currency",
      format: { type: "currency", currency: SAMPLE_CURRENCY },
      aggregation: "sum",
    },
    { id: "growth", header: "Growth", renderer: "trend", format: { type: "percentage", signDisplay: "exceptZero" } },
  ],
  generate,
  kpis,
});
