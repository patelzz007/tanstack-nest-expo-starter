// Scenario 18, Supplier Quality Board: suppliers whose inspected lots are plotted on one shared 0–100 score axis per
// row (a swarm), with accept-rate and spend sparklines over 12 months. A lot is accepted at a score of 70 or more,
// so the accept rate is worked out from the lots themselves.

import { z } from "zod";

import { defineSampleDataset, type SampleKpiInput } from "../toolkit/sample-dataset";
import { companyName } from "../toolkit/sample-names";
import { APAC_MARKETS } from "../toolkit/sample-places";
import type { NonEmptyList, SampleRandom } from "../toolkit/sample-random";
import { moneyBetween, percentOf, SAMPLE_CURRENCY, sampleSeries, sumMinorUnits } from "../toolkit/sample-values";

const CATEGORIES: NonEmptyList<string> = ["Packaging", "Fabrics", "Electronics", "Fasteners", "Resins", "Labels"];
/** The score from which a lot is accepted, on the shared axis (ours). */
export const SUPPLIER_ACCEPT_SCORE = 70;
/** The shared axis of the swarm column. */
export const SUPPLIER_SCORE_AXIS = { min: 0, max: 100 };

/** One supplier. Money is in sen. */
export const SupplierQualityRowSchema = z.object({
  id: z.string(),
  supplier: z.string(),
  category: z.string(),
  country: z.string(),
  lotsInspected: z.int().positive(),
  lotScores: z.array(z.number().min(0).max(100)).min(1),
  acceptRate: z.number().min(0).max(100),
  acceptRateTrend: z.array(z.number().min(0).max(100)).length(12),
  defectPpm: z.int().min(0),
  spend: z.int().min(0),
  spendTrend: z.array(z.int().min(0)).length(12),
});

/** One supplier. */
export type SupplierQualityRow = z.output<typeof SupplierQualityRowSchema>;

/** The suppliers. */
function generate(random: SampleRandom, size: number): SupplierQualityRow[] {
  return Array.from({ length: size }, (_, index): SupplierQualityRow => {
    const quality = random.decimal(55, 92, 1);
    const lotScores = Array.from({ length: random.integer(6, 30) }, (): number =>
      Math.min(100, Math.max(0, random.decimal(quality - 25, quality + 15, 0))),
    );
    const accepted = lotScores.filter((score): boolean => score >= SUPPLIER_ACCEPT_SCORE).length;
    const acceptRate = percentOf(accepted, lotScores.length);
    const spendTrend = Array.from({ length: 12 }, (): number => moneyBetween(random, 8000, 240_000));
    return {
      id: `SUP-${String(index + 1).padStart(3, "0")}`,
      supplier: companyName(random),
      category: random.pick(CATEGORIES),
      country: random.pick(APAC_MARKETS).name,
      lotsInspected: lotScores.length,
      lotScores,
      acceptRate,
      acceptRateTrend: sampleSeries(random, { length: 12, start: acceptRate, volatility: 6, min: 0, max: 100 }),
      defectPpm: random.integer(40, 6000),
      spend: sumMinorUnits(spendTrend),
      spendTrend,
    };
  });
}

/** The strip: spend, lots inspected and the accept rate over every lot shown. */
function kpis(rows: readonly SupplierQualityRow[]): SampleKpiInput[] {
  const lots = rows.reduce((sum, row): number => sum + row.lotsInspected, 0);
  const accepted = rows.reduce(
    (sum, row): number => sum + row.lotScores.filter((score): boolean => score >= SUPPLIER_ACCEPT_SCORE).length,
    0,
  );
  return [
    {
      id: "spend",
      label: "Spend",
      format: { type: "currency", currency: SAMPLE_CURRENCY },
      value: { current: sumMinorUnits(rows.map((row): number => row.spend)), polarity: "neutral" },
      source: { columnId: "spend", aggregation: "sum" },
    },
    {
      id: "lots",
      label: "Lots inspected",
      format: { type: "number" },
      value: { current: lots },
      source: { columnId: "lotsInspected", aggregation: "sum" },
    },
    {
      id: "acceptRate",
      label: "Accepted",
      format: { type: "percentage" },
      value: { current: percentOf(accepted, lots), target: 90 },
    },
  ];
}

/** Scenario 18's dataset. */
export const supplierQualityBoardDataset = defineSampleDataset<SupplierQualityRow>({
  scenario: {
    id: "supplier-quality-board",
    number: "18",
    title: "Supplier Quality Board",
    catalogue: "advanced",
    entry: "DataTable",
    preset: "analytics",
  },
  mode: "eager",
  rowSchema: SupplierQualityRowSchema,
  rowId: (row): string => row.id,
  defaultSize: 28,
  maxSize: 200,
  columns: [
    { id: "supplier", header: "Supplier", renderer: "text", pin: "left" },
    { id: "category", header: "Category", renderer: "badge" },
    { id: "country", header: "Country", renderer: "text" },
    { id: "lotScores", header: "Lot scores", renderer: "sparkline", variant: "bars", planned: "strip" },
    { id: "lotsInspected", header: "Lots", renderer: "number", format: { type: "number" }, aggregation: "sum" },
    { id: "acceptRate", header: "Accept rate", renderer: "percentage", format: { type: "percentage" }, aggregation: "average" },
    { id: "acceptRateTrend", header: "Accept rate, 12 months", renderer: "sparkline", variant: "line" },
    { id: "defectPpm", header: "Defects (ppm)", renderer: "number", format: { type: "number" }, aggregation: "median" },
    {
      id: "spend",
      header: "Spend",
      renderer: "currency",
      format: { type: "currency", currency: SAMPLE_CURRENCY },
      aggregation: "sum",
    },
    { id: "spendTrend", header: "Spend, 12 months", renderer: "sparkline", variant: "area" },
  ],
  generate,
  kpis,
});
