// Scenario 8, Product KPI Grid: 29 products with a picture tile, revenue, margin and discount measured against three
// guardrails the viewer sets with sliders, a 12-week revenue trend with its change, a 26-week promotion calendar, a
// status segment, presence in ten markets and a decision menu. The guardrails are consumer state; their defaults are
// exported so a demo starts from them.

import {
  PRODUCT_KPI_COUNT,
  PRODUCT_KPI_GUARDRAILS,
  PRODUCT_KPI_MARKETS,
  PRODUCT_KPI_PROMO_WEEKS,
  PRODUCT_KPI_TREND_WEEKS,
  type ProductKpiRow,
  ProductKpiRowSchema,
} from "@repo/contracts/showcase";

import { defineSampleDataset, type SampleKpiInput } from "../toolkit/sample-dataset";
import { brandName } from "../toolkit/sample-names";
import type { SampleRandom } from "../toolkit/sample-random";
import {
  moneyBetween,
  percentBetween,
  percentOf,
  recordId,
  SAMPLE_CURRENCY,
  sampleSku,
  sumMinorUnits,
} from "../toolkit/sample-values";

export {
  PRODUCT_KPI_COUNT,
  PRODUCT_KPI_GUARDRAILS,
  PRODUCT_KPI_MARKETS,
  PRODUCT_KPI_PROMO_WEEKS,
  PRODUCT_KPI_TREND_WEEKS,
  ProductKpiRowSchema,
  type ProductKpiRow,
};

const CATEGORIES = ["Kitchen", "Living", "Outdoor", "Travel", "Wellness"];
const NOUNS = ["Kettle", "Lantern", "Tote", "Diffuser", "Blender", "Cushion", "Flask", "Mat"];

/** Whether a product breaks one of the default guardrails. */
export function breaksGuardrails(row: ProductKpiRow): boolean {
  return (
    row.revenue < PRODUCT_KPI_GUARDRAILS.minRevenue ||
    row.margin < PRODUCT_KPI_GUARDRAILS.minMargin ||
    row.discount > PRODUCT_KPI_GUARDRAILS.maxDiscount
  );
}

/** The products. */
function generate(random: SampleRandom, size: number): ProductKpiRow[] {
  return Array.from({ length: size }, (_, index): ProductKpiRow => {
    const weeklyRevenue = Array.from({ length: PRODUCT_KPI_TREND_WEEKS }, (): number => moneyBetween(random, 1500, 14_000));
    const [first] = weeklyRevenue;
    const last = weeklyRevenue[weeklyRevenue.length - 1];
    const promoStart = random.integer(0, PRODUCT_KPI_PROMO_WEEKS - 4);
    const promoLength = random.integer(1, 4);
    return {
      id: recordId("PRD", index + 1, 3),
      name: `${brandName(random)} ${random.pick(NOUNS)}`,
      sku: sampleSku(random, "HW"),
      category: random.pick(CATEGORIES),
      image: null,
      revenue: sumMinorUnits(weeklyRevenue),
      weeklyRevenue,
      revenueChange: percentOf(last - first, first),
      margin: percentBetween(random, 8, 55),
      discount: percentBetween(random, 0, 35),
      promoWeeks: Array.from({ length: PRODUCT_KPI_PROMO_WEEKS }, (_slot, week): 0 | 1 =>
        week >= promoStart && week < promoStart + promoLength ? 1 : 0,
      ),
      marketPresence: PRODUCT_KPI_MARKETS.map((): number => random.integer(0, 3)),
      status: random.pick(ProductKpiRowSchema.shape.status.options),
      decision: random.weighted<ProductKpiRow["decision"]>([
        { value: "undecided", weight: 4 },
        { value: "keep", weight: 3 },
        { value: "promote", weight: 1 },
        { value: "reprice", weight: 1 },
        { value: "delist", weight: 1 },
      ]),
    };
  });
}

/** The mean of some numbers, or 0 for none (a view filtered to nothing). */
function averageOf(values: readonly number[]): number {
  return values.length === 0 ? 0 : values.reduce((sum, value): number => sum + value, 0) / values.length;
}

/** Revenue, average margin, and how many products break a guardrail. */
function kpis(rows: readonly ProductKpiRow[]): SampleKpiInput[] {
  return [
    {
      id: "revenue",
      label: "Revenue, 12 weeks",
      format: { type: "currency", currency: SAMPLE_CURRENCY },
      value: { current: sumMinorUnits(rows.map((row): number => row.revenue)) },
      source: { columnId: "revenue", aggregation: "sum" },
    },
    {
      id: "margin",
      label: "Average margin",
      format: { type: "percentage" },
      value: { current: averageOf(rows.map((row): number => row.margin)), target: PRODUCT_KPI_GUARDRAILS.minMargin },
      source: { columnId: "margin", aggregation: "average" },
    },
    {
      id: "breaches",
      label: "Outside guardrails",
      format: { type: "number" },
      value: { current: rows.filter(breaksGuardrails).length, polarity: "lower" },
    },
  ];
}

/** Scenario 8's dataset. */
export const productKpiGridDataset = defineSampleDataset<ProductKpiRow>({
  scenario: {
    id: "product-kpi-grid",
    number: "8",
    title: "Product KPI Grid",
    catalogue: "advanced",
    entry: "DataTable",
    preset: "scorecard",
  },
  mode: "eager",
  rowSchema: ProductKpiRowSchema,
  rowId: (row): string => row.id,
  defaultSize: PRODUCT_KPI_COUNT,
  maxSize: 200,
  columns: [
    { id: "image", header: "Picture", renderer: "avatar" },
    { id: "name", header: "Product", renderer: "text", pin: "left" },
    { id: "category", header: "Category", renderer: "badge" },
    {
      id: "revenue",
      header: "Revenue",
      renderer: "currency",
      format: { type: "currency", currency: SAMPLE_CURRENCY },
      aggregation: "sum",
    },
    { id: "weeklyRevenue", header: "12 weeks", renderer: "sparkline", variant: "line" },
    { id: "revenueChange", header: "Change", renderer: "trend", format: { type: "percentage" } },
    { id: "margin", header: "Margin", renderer: "percentage", format: { type: "percentage" }, aggregation: "average" },
    { id: "discount", header: "Discount", renderer: "percentage", format: { type: "percentage" }, aggregation: "average" },
    { id: "promoWeeks", header: "Promotions, 26 weeks", renderer: "strip" },
    { id: "marketPresence", header: "Markets", renderer: "sparkline", variant: "dot-matrix" },
    { id: "status", header: "Status", renderer: "status" },
    { id: "decision", header: "Decision", renderer: "badge", editable: true },
  ],
  generate,
  kpis,
});
