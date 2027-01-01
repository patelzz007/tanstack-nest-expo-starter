// Scenario 19, Category Forecast: each department's categories forecast month by month from last year's sales and a
// growth-vs-last-year slider, shown as a month heatmap, with the year's outlook against plan as a bullet per line and
// department totals. The forecasting workbook holds the same model as formulas: last year's months on one sheet, the
// growth inputs and the forecast on another. Last year's amounts are whole ringgit and growth is a whole percentage,
// so every forecast month is a whole number of sen and the formulas' ROUND never meets a tie. The workbook holds
// money in ringgit, as the Spreadsheet reads it, so its ROUND keeps two places.

import { z } from "zod";

import { defineSampleDataset, type SampleKpiInput } from "../toolkit/sample-dataset";
import type { SampleRandom } from "../toolkit/sample-random";
import { SAMPLE_MONTHS } from "../toolkit/sample-time";
import { percentOf, roundMoneyBetween, SAMPLE_CURRENCY, SEN_PER_RINGGIT, sumMinorUnits } from "../toolkit/sample-values";
import { SampleSheet, sampleWorkbook, type SampleWorkbook } from "../toolkit/sample-workbook";

/** The forecast months (`2026-01` …). */
export const CATEGORY_FORECAST_MONTHS: readonly string[] = SAMPLE_MONTHS.map((month): string => month.id);
/** The slider's range, in whole percent. */
export const CATEGORY_GROWTH_RANGE = { min: -10, max: 15 };

/** The departments and their categories (ours: the public page names none). */
const DEPARTMENTS: readonly { readonly name: string; readonly categories: readonly string[] }[] = [
  { name: "Home", categories: ["Cookware", "Bedding", "Storage"] },
  { name: "Fashion", categories: ["Batik", "Footwear", "Accessories"] },
  { name: "Beauty", categories: ["Skincare", "Fragrance", "Hair care"] },
  { name: "Grocery", categories: ["Coffee and tea", "Snacks", "Rice and grains"] },
  { name: "Electronics", categories: ["Audio", "Small appliances", "Phone accessories"] },
  { name: "Outdoor", categories: ["Camping", "Gardening", "Cycling"] },
];

/** One line: a department's category. Money is in sen. */
export const CategoryForecastRowSchema = z.object({
  id: z.string(),
  department: z.string(),
  category: z.string(),
  growth: z.int().min(CATEGORY_GROWTH_RANGE.min).max(CATEGORY_GROWTH_RANGE.max),
  lastYear: z.record(z.string(), z.int().min(0)),
  forecast: z.record(z.string(), z.int().min(0)),
  outlook: z.int().min(0),
  plan: z.int().positive(),
  outlookVsPlan: z.number().min(0),
});

/** One line. */
export type CategoryForecastRow = z.output<typeof CategoryForecastRowSchema>;

/** The lines, from the workbook's stream so the rows and the workbook agree. */
function linesOf(random: SampleRandom, size: number): CategoryForecastRow[] {
  const lines = DEPARTMENTS.flatMap((department, departmentIndex): CategoryForecastRow[] =>
    department.categories.map((category, categoryIndex): CategoryForecastRow => {
      const growth = random.integer(CATEGORY_GROWTH_RANGE.min, CATEGORY_GROWTH_RANGE.max);
      const base = random.integer(20_000, 180_000);
      const lastYearAmounts = CATEGORY_FORECAST_MONTHS.map((): number => roundMoneyBetween(random, base * 0.7, base * 1.3));
      const forecastAmounts = lastYearAmounts.map((amount): number => (amount / SEN_PER_RINGGIT) * (100 + growth));
      const outlook = sumMinorUnits(forecastAmounts);
      const plan = Math.round((outlook / SEN_PER_RINGGIT) * random.decimal(0.9, 1.1, 2)) * SEN_PER_RINGGIT;
      return {
        id: `D${String(departmentIndex + 1)}C${String(categoryIndex + 1)}`,
        department: department.name,
        category,
        growth,
        lastYear: Object.fromEntries(
          CATEGORY_FORECAST_MONTHS.map((month, index): [string, number] => [month, lastYearAmounts[index]]),
        ),
        forecast: Object.fromEntries(
          CATEGORY_FORECAST_MONTHS.map((month, index): [string, number] => [month, forecastAmounts[index]]),
        ),
        outlook,
        plan,
        outlookVsPlan: percentOf(outlook, plan),
      };
    }),
  );
  return lines.slice(0, size);
}

/** The strip: the year's outlook against plan for the lines shown. */
function kpis(rows: readonly CategoryForecastRow[]): SampleKpiInput[] {
  const outlook = sumMinorUnits(rows.map((row): number => row.outlook));
  const plan = sumMinorUnits(rows.map((row): number => row.plan));
  return [
    {
      id: "outlook",
      label: "Outlook",
      format: { type: "currency", currency: SAMPLE_CURRENCY },
      value: { current: outlook, target: plan },
      source: { columnId: "outlook", aggregation: "sum" },
    },
    {
      id: "plan",
      label: "Plan",
      format: { type: "currency", currency: SAMPLE_CURRENCY },
      value: { current: plan, polarity: "neutral" },
      source: { columnId: "plan", aggregation: "sum" },
    },
    {
      id: "vsPlan",
      label: "Outlook vs plan",
      format: { type: "percentage" },
      value: { current: percentOf(outlook, plan), target: 100 },
    },
  ];
}

/** The forecasting workbook, built from the same lines. */
function workbookOf(random: SampleRandom): SampleWorkbook {
  const lines = linesOf(random, Number.MAX_SAFE_INTEGER);
  const lineIds = lines.map((line): string => line.id);
  const history = new SampleSheet("last-year", "LastYear", lineIds, ["label", ...CATEGORY_FORECAST_MONTHS]);
  const sheet = new SampleSheet(
    "forecast",
    "Forecast",
    [...lineIds, "total"],
    ["label", "growth", ...CATEGORY_FORECAST_MONTHS, "outlook", "plan", "vsPlan"],
  );
  const [firstMonth] = CATEGORY_FORECAST_MONTHS;
  const lastMonth = CATEGORY_FORECAST_MONTHS[CATEGORY_FORECAST_MONTHS.length - 1];
  const [firstLine] = lines;
  const lastLine = lineIds[lineIds.length - 1];
  for (const line of lines) {
    sheet
      .text(line.id, "label", `${line.department} · ${line.category}`)
      .number(line.id, "growth", line.growth)
      .money(line.id, "plan", line.plan);
    history.text(line.id, "label", `${line.department} · ${line.category}`);
    for (const month of CATEGORY_FORECAST_MONTHS) {
      history.money(line.id, month, line.lastYear[month]);
      const growth = sheet.address(line.id, "growth", "column");
      sheet.formula(line.id, month, `=ROUND(LastYear!${history.address(line.id, month)}*(1+${growth}/100),2)`);
    }
    sheet.formula(line.id, "outlook", `=SUM(${sheet.range(line.id, firstMonth, line.id, lastMonth)})`);
  }
  sheet.text("total", "label", "Total");
  for (const column of [...CATEGORY_FORECAST_MONTHS, "outlook", "plan"]) {
    sheet.formula("total", column, `=SUM(${sheet.range(firstLine.id, column, lastLine, column)})`);
  }
  for (const rowId of [...lineIds, "total"]) {
    sheet.formula(rowId, "vsPlan", `=ROUND(${sheet.address(rowId, "outlook")}/${sheet.address(rowId, "plan")}*100,1)`);
  }
  sheet
    .moneyCheck(firstLine.id, "outlook", `${firstLine.category} outlook`, firstLine.outlook)
    .moneyCheck(firstLine.id, lastMonth, `${firstLine.category} December forecast`, firstLine.forecast[lastMonth])
    .moneyCheck("total", "outlook", "Total outlook", sumMinorUnits(lines.map((line): number => line.outlook)))
    .moneyCheck("total", "plan", "Total plan", sumMinorUnits(lines.map((line): number => line.plan)));
  return sampleWorkbook([history, sheet]);
}

/** The number of lines. */
const LINE_COUNT = 18;

/** Scenario 19's dataset. */
export const categoryForecastDataset = defineSampleDataset<CategoryForecastRow>({
  scenario: {
    id: "category-forecast",
    number: "19",
    title: "Category Forecast",
    catalogue: "advanced",
    entry: "DataTable",
    preset: "financial",
  },
  mode: "eager",
  rowSchema: CategoryForecastRowSchema,
  rowId: (row): string => row.id,
  defaultSize: LINE_COUNT,
  maxSize: LINE_COUNT,
  columns: [
    { id: "category", header: "Category", renderer: "text", pin: "left" },
    { id: "department", header: "Department", renderer: "badge" },
    { id: "growth", header: "Growth vs last year", renderer: "trend", format: { type: "number" }, editable: true },
    {
      id: "forecast",
      header: "Forecast",
      renderer: "heatmap",
      format: { type: "currency", currency: SAMPLE_CURRENCY },
      aggregation: "sum",
      repeat: "CATEGORY_FORECAST_MONTHS",
    },
    {
      id: "outlook",
      header: "Outlook",
      renderer: "currency",
      format: { type: "currency", currency: SAMPLE_CURRENCY },
      aggregation: "sum",
    },
    {
      id: "plan",
      header: "Plan",
      renderer: "currency",
      format: { type: "currency", currency: SAMPLE_CURRENCY },
      aggregation: "sum",
    },
    {
      id: "outlookVsPlan",
      header: "Outlook vs plan",
      renderer: "bar",
      variant: "bullet",
      format: { type: "percentage" },
    },
  ],
  generate: (random, size): CategoryForecastRow[] => linesOf(random.fork("workbook"), size),
  kpis,
  workbook: workbookOf,
});
