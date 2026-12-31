// Scenario 24, Category Margin: departments, categories and lines (a three-level tree with a breadcrumb drill path),
// with revenue and gross profit by month, the margin rate, its month-on-month and year-on-year moves in basis points,
// and a 52-week promotion band. Lines hold the drawn values; every parent sums its children, so a parent's margin is
// its own profit over its own revenue, never an average of rates.

import { z } from "zod";

import { defineSampleDataset, type SampleKpiInput } from "../toolkit/sample-dataset";
import type { SampleRandom } from "../toolkit/sample-random";
import { SAMPLE_MONTHS } from "../toolkit/sample-time";
import { percentOf, roundMoneyBetween, SAMPLE_CURRENCY, sumMinorUnits } from "../toolkit/sample-values";

/** The month columns: `2026-01` … `2026-12`. */
export const CATEGORY_MARGIN_MONTHS: readonly string[] = SAMPLE_MONTHS.map((month): string => month.id);
/** The weeks of the promotion band. */
export const CATEGORY_MARGIN_WEEKS = 52;

/** The tree: departments, their categories, and each category's lines. */
const TREE: readonly {
  readonly name: string;
  readonly categories: readonly { readonly name: string; readonly lines: readonly string[] }[];
}[] = [
  {
    name: "Fresh",
    categories: [
      { name: "Produce", lines: ["Local greens", "Tropical fruit", "Herbs"] },
      { name: "Bakery", lines: ["Bread", "Kuih", "Cakes"] },
      { name: "Seafood", lines: ["Fish", "Prawns", "Shellfish"] },
    ],
  },
  {
    name: "Grocery",
    categories: [
      { name: "Rice and noodles", lines: ["Rice", "Dried noodles", "Instant noodles"] },
      { name: "Beverages", lines: ["Kopi", "Tea", "Soft drinks"] },
      { name: "Snacks", lines: ["Crackers", "Nuts", "Confectionery"] },
    ],
  },
  {
    name: "Household",
    categories: [
      { name: "Cleaning", lines: ["Detergent", "Surface care", "Paper goods"] },
      { name: "Kitchen", lines: ["Cookware", "Storage", "Utensils"] },
      { name: "Laundry", lines: ["Powder", "Softener", "Accessories"] },
    ],
  },
  {
    name: "Personal care",
    categories: [
      { name: "Hair care", lines: ["Shampoo", "Conditioner", "Styling"] },
      { name: "Oral care", lines: ["Toothpaste", "Brushes", "Mouthwash"] },
      { name: "Skin care", lines: ["Sunscreen", "Moisturiser", "Cleanser"] },
    ],
  },
];

/** One row of the tree. Money is in sen; rates are percentages; moves are basis points. */
export const CategoryMarginRowSchema = z.object({
  id: z.string(),
  parentId: z.string().nullable(),
  depth: z.int().min(0).max(2),
  path: z.array(z.string()).min(1).max(3),
  name: z.string(),
  revenue: z.record(z.string(), z.int().min(0)),
  grossProfit: z.record(z.string(), z.int()),
  margin: z.record(z.string(), z.number()),
  yearRevenue: z.int().min(0),
  yearProfit: z.int(),
  marginRate: z.number(),
  priorYearRevenue: z.int().min(0),
  priorYearProfit: z.int(),
  momBps: z.int(),
  yoyBps: z.int(),
  promoWeeks: z.array(z.int().min(0).max(1)).length(CATEGORY_MARGIN_WEEKS),
});

/** One row. */
export type CategoryMarginRow = z.output<typeof CategoryMarginRowSchema>;

/** The money a row holds, before its rates are worked out. */
interface Totals {
  readonly revenue: readonly number[];
  readonly profit: readonly number[];
  readonly priorRevenue: number;
  readonly priorProfit: number;
  readonly promoWeeks: readonly number[];
}

/** A line's drawn totals. */
function lineTotals(random: SampleRandom): Totals {
  const baseRate = random.decimal(0.12, 0.42, 3);
  const revenue = CATEGORY_MARGIN_MONTHS.map((): number => roundMoneyBetween(random, 20_000, 160_000));
  const profit = revenue.map((amount): number => Math.round(amount * (baseRate + random.decimal(-0.04, 0.04, 3))));
  const priorRevenue = Math.round(sumMinorUnits(revenue) * random.decimal(0.8, 1.1, 3));
  return {
    revenue,
    profit,
    priorRevenue,
    priorProfit: Math.round(priorRevenue * (baseRate + random.decimal(-0.05, 0.05, 3))),
    promoWeeks: Array.from({ length: CATEGORY_MARGIN_WEEKS }, (): number => (random.chance(0.2) ? 1 : 0)),
  };
}

/** The sum of several rows' totals; a parent's promotion band marks a week any child promoted. */
function sumTotals(children: readonly Totals[]): Totals {
  const add = (pick: (totals: Totals) => readonly number[], index: number): number =>
    sumMinorUnits(children.map((child): number => pick(child)[index]));
  return {
    revenue: CATEGORY_MARGIN_MONTHS.map((_, index): number => add((totals) => totals.revenue, index)),
    profit: CATEGORY_MARGIN_MONTHS.map((_, index): number => add((totals) => totals.profit, index)),
    priorRevenue: sumMinorUnits(children.map((child): number => child.priorRevenue)),
    priorProfit: sumMinorUnits(children.map((child): number => child.priorProfit)),
    promoWeeks: Array.from({ length: CATEGORY_MARGIN_WEEKS }, (_, week): number =>
      Math.max(...children.map((child): number => child.promoWeeks[week])),
    ),
  };
}

/** A margin rate in percent, to two places. */
function rate(profit: number, revenue: number): number {
  return percentOf(profit, revenue, 2);
}

/** A row from its place in the tree and its totals. */
function rowOf(id: string, parentId: string | null, path: readonly string[], totals: Totals): CategoryMarginRow {
  const yearRevenue = sumMinorUnits(totals.revenue);
  const yearProfit = sumMinorUnits(totals.profit);
  const margins = totals.revenue.map((amount, index): number => rate(totals.profit[index], amount));
  const marginRate = rate(yearProfit, yearRevenue);
  return {
    id,
    parentId,
    depth: path.length - 1,
    path: [...path],
    name: path[path.length - 1],
    revenue: Object.fromEntries(CATEGORY_MARGIN_MONTHS.map((month, index): [string, number] => [month, totals.revenue[index]])),
    grossProfit: Object.fromEntries(
      CATEGORY_MARGIN_MONTHS.map((month, index): [string, number] => [month, totals.profit[index]]),
    ),
    margin: Object.fromEntries(CATEGORY_MARGIN_MONTHS.map((month, index): [string, number] => [month, margins[index]])),
    yearRevenue,
    yearProfit,
    marginRate,
    priorYearRevenue: totals.priorRevenue,
    priorYearProfit: totals.priorProfit,
    momBps: Math.round((margins[margins.length - 1] - margins[margins.length - 2]) * 100),
    yoyBps: Math.round((marginRate - rate(totals.priorProfit, totals.priorRevenue)) * 100),
    promoWeeks: [...totals.promoWeeks],
  };
}

/** The tree, depth first: each department, then each of its categories followed by the category's lines. */
function generate(random: SampleRandom, size: number): CategoryMarginRow[] {
  const rows: CategoryMarginRow[] = [];
  TREE.forEach((department, departmentIndex): void => {
    const departmentId = `d${String(departmentIndex + 1)}`;
    const categoryRows: CategoryMarginRow[][] = [];
    const categoryTotals = department.categories.map((category, categoryIndex): Totals => {
      const categoryId = `${departmentId}c${String(categoryIndex + 1)}`;
      const lines = category.lines.map((line, lineIndex): [CategoryMarginRow, Totals] => {
        const totals = lineTotals(random);
        return [
          rowOf(`${categoryId}l${String(lineIndex + 1)}`, categoryId, [department.name, category.name, line], totals),
          totals,
        ];
      });
      const totals = sumTotals(lines.map(([, line]): Totals => line));
      categoryRows.push([
        rowOf(categoryId, departmentId, [department.name, category.name], totals),
        ...lines.map(([row]): CategoryMarginRow => row),
      ]);
      return totals;
    });
    rows.push(rowOf(departmentId, null, [department.name], sumTotals(categoryTotals)), ...categoryRows.flat());
  });
  return rows.slice(0, size);
}

/** The KPIs: the whole business, from the departments (the roots), so no level is counted twice. */
function kpis(rows: readonly CategoryMarginRow[]): SampleKpiInput[] {
  const roots = rows.filter((row): boolean => row.depth === 0);
  const revenue = sumMinorUnits(roots.map((row): number => row.yearRevenue));
  const profit = sumMinorUnits(roots.map((row): number => row.yearProfit));
  const priorRevenue = sumMinorUnits(roots.map((row): number => row.priorYearRevenue));
  const priorProfit = sumMinorUnits(roots.map((row): number => row.priorYearProfit));
  return [
    {
      id: "revenue",
      label: "Revenue",
      format: { type: "currency", currency: SAMPLE_CURRENCY },
      value: { current: revenue, previous: priorRevenue },
    },
    {
      id: "profit",
      label: "Gross profit",
      format: { type: "currency", currency: SAMPLE_CURRENCY },
      value: { current: profit, previous: priorProfit },
    },
    {
      id: "margin",
      label: "Margin",
      format: { type: "percentage", maximumFractionDigits: 2 },
      value: { current: rate(profit, revenue), previous: rate(priorProfit, priorRevenue) },
    },
  ];
}

/** Scenario 24's dataset. */
export const categoryMarginDataset = defineSampleDataset<CategoryMarginRow>({
  scenario: {
    id: "category-margin",
    number: "24",
    title: "Category Margin",
    catalogue: "advanced",
    entry: "DataTable",
    preset: "financial",
  },
  mode: "eager",
  rowSchema: CategoryMarginRowSchema,
  rowId: (row): string => row.id,
  defaultSize: 52,
  maxSize: 52,
  columns: [
    { id: "name", header: "Department / category / line", renderer: "text", pin: "left" },
    {
      id: "margin",
      header: "Margin",
      renderer: "percentage",
      format: { type: "percentage", maximumFractionDigits: 2 },
      repeat: "CATEGORY_MARGIN_MONTHS",
    },
    {
      id: "marginRate",
      header: "Year margin",
      renderer: "percentage",
      format: { type: "percentage", maximumFractionDigits: 2 },
      aggregation: "weightedAverage",
    },
    { id: "momBps", header: "MoM (bps)", renderer: "trend", format: { type: "number" } },
    { id: "yoyBps", header: "YoY (bps)", renderer: "trend", format: { type: "number" } },
    { id: "promoWeeks", header: "Promotions", renderer: "sparkline", variant: "bars", planned: "strip" },
    {
      id: "revenue",
      header: "Revenue",
      renderer: "currency",
      format: { type: "currency", currency: SAMPLE_CURRENCY },
      aggregation: "sum",
      repeat: "CATEGORY_MARGIN_MONTHS",
    },
    {
      id: "yearRevenue",
      header: "Year revenue",
      renderer: "currency",
      format: { type: "currency", currency: SAMPLE_CURRENCY },
      aggregation: "sum",
    },
    {
      id: "yearProfit",
      header: "Year gross profit",
      renderer: "currency",
      format: { type: "currency", currency: SAMPLE_CURRENCY },
      aggregation: "sum",
    },
  ],
  generate,
  kpis,
});
