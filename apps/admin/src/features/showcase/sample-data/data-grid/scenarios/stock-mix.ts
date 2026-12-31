// Scenario 6, Stock Mix: the share of each category in each store's stock, between the pinned store and capacity
// columns on the left and the pinned Total on the right, against a target mix. A workbook has one sheet per season;
// each holds the target row, a row per store (the shares are the inputs people copy, paste and fill), the average
// mix and its gap to target, all as formulas. The rows are the first season's plan, with the order each store would
// stage (units per category).

import { z } from "zod";

import { defineSampleDataset } from "../toolkit/sample-dataset";
import { MALAYSIAN_STATES } from "../toolkit/sample-places";
import type { SampleRandom } from "../toolkit/sample-random";
import { SampleSheet, sampleWorkbook, type SampleWorkbook } from "../toolkit/sample-workbook";

/** The category columns, in order. */
export const STOCK_MIX_CATEGORIES: readonly string[] = ["apparel", "footwear", "homeware", "beauty", "electronics", "toys"];
/** The seasons, one sheet each (sheet names a formula can write without quotes). */
export const STOCK_MIX_SEASONS: readonly { readonly id: string; readonly name: string }[] = [
  { id: "cny", name: "CNY" },
  { id: "raya", name: "Raya" },
  { id: "mid-year", name: "MidYear" },
  { id: "year-end", name: "YearEnd" },
];

/** One store's plan for the first season. Shares are whole percentages that add up to 100. */
export const StockMixRowSchema = z.object({
  id: z.string(),
  store: z.string(),
  region: z.string(),
  format: z.enum(["Mall", "High street", "Outlet"]),
  capacity: z.int().positive(),
  shares: z.record(z.string(), z.int().min(0).max(100)),
  targetShares: z.record(z.string(), z.int().min(0).max(100)),
  total: z.literal(100),
  orderUnits: z.record(z.string(), z.int().min(0)),
  orderStatus: z.enum(["draft", "staged", "submitted"]),
});

/** One store. */
export type StockMixRow = z.output<typeof StockMixRowSchema>;

/** One store as the plan holds it. */
interface PlannedStore {
  readonly id: string;
  readonly name: string;
  readonly region: string;
  readonly capacity: number;
  readonly format: StockMixRow["format"];
}

/** One season of the plan: the target shares, and each store's shares in store order. */
interface SeasonPlan {
  readonly id: string;
  readonly name: string;
  readonly target: readonly number[];
  readonly stores: readonly (readonly number[])[];
}

/** The whole plan. */
interface StockPlan {
  readonly stores: readonly PlannedStore[];
  readonly seasons: readonly SeasonPlan[];
}

/** Whole percentages, one per category, that add up to exactly 100: the last takes what rounding leaves. */
function sharesOf(random: SampleRandom): number[] {
  const weights = STOCK_MIX_CATEGORIES.map((): number => random.integer(2, 12));
  const total = weights.reduce((sum, weight): number => sum + weight, 0);
  const shares = weights.slice(0, -1).map((weight): number => Math.floor((weight * 100) / total));
  return [...shares, 100 - shares.reduce((sum, share): number => sum + share, 0)];
}

/** The plan for a seed: one store per state, and four seasons of shares. */
function planOf(random: SampleRandom): StockPlan {
  const stores = MALAYSIAN_STATES.map((state): PlannedStore => ({
    id: state.code,
    name: `${random.pick(state.towns)} store`,
    region: state.region,
    capacity: random.integer(20, 120) * 100,
    format: random.pick(StockMixRowSchema.shape.format.options),
  }));
  const seasons = STOCK_MIX_SEASONS.map((season): SeasonPlan => ({
    ...season,
    target: sharesOf(random),
    stores: stores.map((): number[] => sharesOf(random)),
  }));
  return { stores, seasons };
}

/** A category-keyed record from values in category order. */
function byCategory(values: readonly number[]): Record<string, number> {
  return Object.fromEntries(STOCK_MIX_CATEGORIES.map((category, index): [string, number] => [category, values[index]]));
}

/** The first season's rows. */
function rowsOf(plan: StockPlan): StockMixRow[] {
  const [first] = plan.seasons;
  return plan.stores.map((store, index): StockMixRow => {
    const shares = first.stores[index];
    return {
      id: store.id,
      store: store.name,
      region: store.region,
      format: store.format,
      capacity: store.capacity,
      shares: byCategory(shares),
      targetShares: byCategory(first.target),
      total: 100,
      orderUnits: byCategory(shares.map((share): number => Math.round((store.capacity * share) / 100))),
      orderStatus: StockMixRowSchema.shape.orderStatus.options[index % 3],
    };
  });
}

/** One season's sheet: target, stores, average and gap rows; capacity, category and total columns. */
function seasonSheet(plan: StockPlan, season: SeasonPlan): SampleSheet {
  const storeIds = plan.stores.map((store): string => store.id);
  const columns = ["store", "capacity", ...STOCK_MIX_CATEGORIES, "total"];
  const sheet = new SampleSheet(season.id, season.name, ["target", ...storeIds, "average", "gap"], columns);
  const [firstCategory] = STOCK_MIX_CATEGORIES;
  const lastCategory = STOCK_MIX_CATEGORIES[STOCK_MIX_CATEGORIES.length - 1];
  const totalOf = (rowId: string): string => `=SUM(${sheet.range(rowId, firstCategory, rowId, lastCategory)})`;
  const [firstStore] = storeIds;
  const lastStore = storeIds[storeIds.length - 1];

  sheet.text("target", "store", "Target mix").formula("target", "total", totalOf("target"));
  sheet.text("average", "store", "Average mix").text("gap", "store", "Gap to target");
  sheet.formula("average", "capacity", `=SUM(${sheet.range(firstStore, "capacity", lastStore, "capacity")})`);
  STOCK_MIX_CATEGORIES.forEach((category, index): void => {
    sheet.number("target", category, season.target[index]);
    sheet.formula("average", category, `=ROUND(AVERAGE(${sheet.range(firstStore, category, lastStore, category)}),2)`);
    sheet.formula("gap", category, `=${sheet.address("average", category)}-${sheet.address("target", category)}`);
  });
  sheet.formula("average", "total", totalOf("average")).formula("gap", "total", totalOf("gap"));
  plan.stores.forEach((store, index): void => {
    sheet
      .text(store.id, "store", store.name)
      .number(store.id, "capacity", store.capacity)
      .formula(store.id, "total", totalOf(store.id));
    STOCK_MIX_CATEGORIES.forEach((category, column): void => {
      sheet.number(store.id, category, season.stores[index][column]);
    });
  });

  // What the engine must find: every total is 100, and the first category's average and gap.
  const firstShares = season.stores.map(([share]): number => share);
  const [firstTarget] = season.target;
  const average = Math.round((firstShares.reduce((sum, share): number => sum + share, 0) / firstShares.length) * 100) / 100;
  sheet
    .check("target", "total", `${season.name} target total`, 100)
    .check(firstStore, "total", `${season.name} first store total`, 100)
    .check(lastStore, "total", `${season.name} last store total`, 100)
    .check(
      "average",
      "capacity",
      `${season.name} capacity`,
      plan.stores.reduce((sum, store): number => sum + store.capacity, 0),
    )
    .check("average", firstCategory, `${season.name} average ${firstCategory}`, average)
    .check("gap", firstCategory, `${season.name} gap ${firstCategory}`, average - firstTarget);
  return sheet;
}

/** The workbook: a sheet per season. */
function workbookOf(random: SampleRandom): SampleWorkbook {
  const plan = planOf(random);
  return sampleWorkbook(plan.seasons.map((season): SampleSheet => seasonSheet(plan, season)));
}

/** Scenario 6's dataset: the first season's stores, and the four seasons' workbook. */
export const stockMixDataset = defineSampleDataset<StockMixRow>({
  scenario: { id: "stock-mix", number: "6", title: "Stock Mix", catalogue: "advanced", entry: "Spreadsheet", preset: "planning" },
  mode: "eager",
  rowSchema: StockMixRowSchema,
  rowId: (row): string => row.id,
  defaultSize: MALAYSIAN_STATES.length,
  maxSize: MALAYSIAN_STATES.length,
  columns: [
    { id: "store", header: "Store", renderer: "text", pin: "left" },
    { id: "region", header: "Region", renderer: "badge" },
    { id: "format", header: "Format", renderer: "badge" },
    {
      id: "capacity",
      header: "Capacity (units)",
      renderer: "number",
      format: { type: "number" },
      aggregation: "sum",
      pin: "left",
    },
    {
      id: "shares",
      header: "Share",
      renderer: "percentage",
      planned: "bar:bullet",
      format: { type: "percentage", maximumFractionDigits: 0 },
      editable: true,
      repeat: "STOCK_MIX_CATEGORIES",
    },
    {
      id: "total",
      header: "Total",
      renderer: "percentage",
      format: { type: "percentage", maximumFractionDigits: 0 },
      pin: "right",
    },
    { id: "orderStatus", header: "Order", renderer: "status" },
  ],
  generate: (random, size): StockMixRow[] => rowsOf(planOf(random.fork("workbook"))).slice(0, size),
  workbook: workbookOf,
});
