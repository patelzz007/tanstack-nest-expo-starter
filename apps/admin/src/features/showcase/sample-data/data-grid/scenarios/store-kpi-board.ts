// Scenario 16, Store KPI Board: 94 stores in 10 countries, grouped by a country rail and filtered by format, with this
// month's sales, transactions, basket, conversion and margin against the prior year, a 12-month dot matrix of sales
// change, value and change bars, and a goal-pace gauge. Every amount is reported in MYR (answer 27).

import { z } from "zod";

import { defineSampleDataset, type SampleKpiInput } from "../toolkit/sample-dataset";
import { APAC_MARKETS, type SampleMarket } from "../toolkit/sample-places";
import type { SampleRandom } from "../toolkit/sample-random";
import { SAMPLE_MONTHS } from "../toolkit/sample-time";
import { moneyBetween, percentOf, SAMPLE_CURRENCY, sumMinorUnits } from "../toolkit/sample-values";

/** The store formats the quick filter offers. */
const FormatSchema = z.enum(["Flagship", "Mall", "Street", "Outlet", "Express"]);

/** How many stores each of the first ten markets has: 94 in all (the split is ours). */
const STORES_PER_MARKET: readonly number[] = [20, 12, 11, 10, 9, 8, 8, 6, 6, 4];

/** The ten markets of the board. */
export const STORE_KPI_MARKETS: readonly SampleMarket[] = APAC_MARKETS.slice(0, STORES_PER_MARKET.length);

/** The month columns of the dot matrix (`2026-01` …). */
export const STORE_KPI_MONTHS: readonly string[] = SAMPLE_MONTHS.map((month): string => month.id);

/** One store. Money is in sen; changes are percentages against the same month of the prior year. */
export const StoreKpiRowSchema = z.object({
  id: z.string(),
  store: z.string(),
  country: z.string(),
  countryCode: z.string().length(2),
  flag: z.string(),
  format: FormatSchema,
  sales: z.int().min(0),
  salesPriorYear: z.int().positive(),
  salesChange: z.number(),
  transactions: z.int().positive(),
  basket: z.int().min(0),
  conversion: z.number().min(0).max(100),
  margin: z.number(),
  monthlySalesChange: z.record(z.string(), z.number()),
  goalPace: z.number().min(0).max(150),
});

/** One store. */
export type StoreKpiRow = z.output<typeof StoreKpiRowSchema>;

/** The 94 stores, market by market. */
function generate(random: SampleRandom, size: number): StoreKpiRow[] {
  let serial = 0;
  const stores = STORE_KPI_MARKETS.flatMap((market, marketIndex): StoreKpiRow[] =>
    Array.from({ length: STORES_PER_MARKET[marketIndex] }, (_, storeIndex): StoreKpiRow => {
      serial += 1;
      const format = random.pick(FormatSchema.options);
      const salesPriorYear = moneyBetween(random, 180_000, 1_400_000);
      const sales = Math.round(salesPriorYear * random.decimal(0.82, 1.22, 3));
      const transactions = random.integer(2500, 26_000);
      return {
        id: `ST-${String(serial).padStart(3, "0")}`,
        store: `${random.pick(market.cities)} ${format} ${String(storeIndex + 1)}`,
        country: market.name,
        countryCode: market.iso2,
        flag: market.flag,
        format,
        sales,
        salesPriorYear,
        salesChange: Math.round((percentOf(sales, salesPriorYear, 2) - 100) * 100) / 100,
        transactions,
        basket: Math.round(sales / transactions),
        conversion: random.decimal(8, 42, 1),
        margin: random.decimal(18, 46, 1),
        monthlySalesChange: Object.fromEntries(
          STORE_KPI_MONTHS.map((month): [string, number] => [month, random.decimal(-18, 22, 1)]),
        ),
        goalPace: random.decimal(60, 130, 1),
      };
    }),
  );
  return stores.slice(0, size);
}

/** The strip: sales of the stores shown against the prior year, the average goal pace, and the store count. */
function kpis(rows: readonly StoreKpiRow[]): SampleKpiInput[] {
  const sales = sumMinorUnits(rows.map((row): number => row.sales));
  const prior = sumMinorUnits(rows.map((row): number => row.salesPriorYear));
  const pace = rows.reduce((sum, row): number => sum + row.goalPace, 0);
  return [
    {
      id: "sales",
      label: "Sales",
      format: { type: "currency", currency: SAMPLE_CURRENCY },
      value: { current: sales, previous: prior },
      source: { columnId: "sales", aggregation: "sum" },
    },
    {
      id: "goalPace",
      label: "Goal pace",
      format: { type: "percentage" },
      value: { current: rows.length === 0 ? 0 : pace / rows.length, target: 100 },
      source: { columnId: "goalPace", aggregation: "average" },
    },
    {
      id: "stores",
      label: "Stores",
      format: { type: "number" },
      value: { current: rows.length },
      source: { columnId: "sales", aggregation: "count" },
    },
  ];
}

/** The number of stores. */
const STORE_COUNT = 94;

/** Scenario 16's dataset. */
export const storeKpiBoardDataset = defineSampleDataset<StoreKpiRow>({
  scenario: {
    id: "store-kpi-board",
    number: "16",
    title: "Store KPI Board",
    catalogue: "advanced",
    entry: "DataTable",
    preset: "scorecard",
  },
  mode: "eager",
  rowSchema: StoreKpiRowSchema,
  rowId: (row): string => row.id,
  defaultSize: STORE_COUNT,
  maxSize: STORE_COUNT,
  columns: [
    { id: "store", header: "Store", renderer: "text", pin: "left" },
    { id: "country", header: "Country", renderer: "avatar" },
    { id: "format", header: "Format", renderer: "badge" },
    {
      id: "sales",
      header: "Sales",
      renderer: "bar",
      variant: "value",
      format: { type: "currency", currency: SAMPLE_CURRENCY },
      aggregation: "sum",
    },
    {
      id: "salesChange",
      header: "vs prior year",
      renderer: "bar",
      variant: "diverging",
      format: { type: "percentage", maximumFractionDigits: 1 },
    },
    { id: "transactions", header: "Transactions", renderer: "number", format: { type: "number" }, aggregation: "sum" },
    {
      id: "basket",
      header: "Basket",
      renderer: "currency",
      format: { type: "currency", currency: SAMPLE_CURRENCY },
      aggregation: "average",
    },
    { id: "conversion", header: "Conversion", renderer: "percentage", format: { type: "percentage" }, aggregation: "average" },
    { id: "margin", header: "Margin", renderer: "percentage", format: { type: "percentage" }, aggregation: "average" },
    {
      id: "monthlySalesChange",
      header: "Sales change",
      renderer: "heatmap",
      planned: "sparkline:dot-matrix",
      format: { type: "percentage" },
      repeat: "STORE_KPI_MONTHS",
    },
    {
      id: "goalPace",
      header: "Goal pace",
      renderer: "progress",
      variant: "ring",
      planned: "progress:gauge",
      format: { type: "percentage" },
    },
  ],
  generate,
  kpis,
});
