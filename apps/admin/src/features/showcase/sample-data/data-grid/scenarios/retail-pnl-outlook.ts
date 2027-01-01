// Scenario 15, Retail P&L Outlook: 18 lines in 5 sections over the 12 months of 2026, as a workbook. January to
// September are actuals; October to December are the forecast, typed (or pasted) into the input lines. Subtotals,
// gross margin, the margin rates and operating profit are formulas; so are the full-year column and the variance
// against the budget column, which the demo flags past a tolerance. The lines hold money in sen, as the currency
// renderer reads it; the workbook holds it in ringgit, as a spreadsheet does (major units, as in Excel). A rate is a
// percentage.

import { z } from "zod";

import { defineSampleDataset } from "../toolkit/sample-dataset";
import type { SampleRandom } from "../toolkit/sample-random";
import { SAMPLE_MONTHS } from "../toolkit/sample-time";
import { roundMoneyBetween, SAMPLE_CURRENCY, SEN_PER_RINGGIT } from "../toolkit/sample-values";
import { SampleSheet, sampleWorkbook, type SampleWorkbook } from "../toolkit/sample-workbook";

/** The month columns' ids (`2026-01` …). */
export const RETAIL_PNL_MONTHS: readonly string[] = SAMPLE_MONTHS.map((month): string => month.id);
/** January to September: actuals, read-only. */
export const RETAIL_PNL_ACTUAL_MONTHS: readonly string[] = RETAIL_PNL_MONTHS.slice(0, 9);
/** October to December: the forecast, editable on input lines. */
export const RETAIL_PNL_FORECAST_MONTHS: readonly string[] = RETAIL_PNL_MONTHS.slice(9);
/** The first and last month columns. */
const [FIRST_MONTH] = RETAIL_PNL_MONTHS;
const LAST_MONTH = RETAIL_PNL_MONTHS[RETAIL_PNL_MONTHS.length - 1];
/** A variance past this share of the budget is flagged (ours: the public page gives no figure). */
export const RETAIL_PNL_TOLERANCE_PERCENT = 5;
/** The sheet's columns after the months. */
const TOTAL_COLUMNS = ["fullYear", "budget", "variance"];

/** What a line is. */
const KindSchema = z.enum(["input", "subtotal", "computed", "rate"]);

/** One line of the outlook. `months` and `budget` hold the typed inputs in sen (null where the cell is a formula). */
export const RetailPnlLineSchema = z.object({
  id: z.string(),
  section: z.enum(["Revenue", "Cost of sales", "Gross margin", "Operating expenses", "Profit"]),
  label: z.string(),
  kind: KindSchema,
  format: z.enum(["currency", "percentage"]),
  editable: z.boolean(),
  months: z.record(z.string(), z.int().nullable()),
  budget: z.int().nullable(),
  confidence: z.enum(["High", "Medium", "Low"]).nullable(),
});

/** One line. */
export type RetailPnlLine = z.output<typeof RetailPnlLineSchema>;

/** A line: its place, and for an input line the range of a month's amount, in ringgit. */
interface LineDefinition {
  readonly id: string;
  readonly section: RetailPnlLine["section"];
  readonly label: string;
  readonly kind: RetailPnlLine["kind"];
  readonly low: number;
  readonly high: number;
}

const LINES: readonly LineDefinition[] = [
  { id: "storeSales", section: "Revenue", label: "Store sales", kind: "input", low: 820_000, high: 1_150_000 },
  { id: "onlineSales", section: "Revenue", label: "Online sales", kind: "input", low: 210_000, high: 380_000 },
  { id: "wholesale", section: "Revenue", label: "Wholesale", kind: "input", low: 90_000, high: 160_000 },
  { id: "netRevenue", section: "Revenue", label: "Net revenue", kind: "subtotal", low: 0, high: 0 },
  { id: "merchandise", section: "Cost of sales", label: "Merchandise cost", kind: "input", low: 520_000, high: 760_000 },
  { id: "freight", section: "Cost of sales", label: "Freight in", kind: "input", low: 30_000, high: 55_000 },
  { id: "shrinkage", section: "Cost of sales", label: "Shrinkage", kind: "input", low: 8000, high: 19_000 },
  { id: "costOfSales", section: "Cost of sales", label: "Cost of sales", kind: "subtotal", low: 0, high: 0 },
  { id: "grossMargin", section: "Gross margin", label: "Gross margin", kind: "computed", low: 0, high: 0 },
  { id: "grossMarginRate", section: "Gross margin", label: "Gross margin rate", kind: "rate", low: 0, high: 0 },
  { id: "payroll", section: "Operating expenses", label: "Payroll", kind: "input", low: 150_000, high: 190_000 },
  { id: "rent", section: "Operating expenses", label: "Rent", kind: "input", low: 95_000, high: 105_000 },
  { id: "marketing", section: "Operating expenses", label: "Marketing", kind: "input", low: 25_000, high: 70_000 },
  { id: "utilities", section: "Operating expenses", label: "Utilities", kind: "input", low: 18_000, high: 26_000 },
  { id: "opex", section: "Operating expenses", label: "Operating expenses", kind: "subtotal", low: 0, high: 0 },
  { id: "operatingProfit", section: "Profit", label: "Operating profit", kind: "computed", low: 0, high: 0 },
  { id: "operatingMargin", section: "Profit", label: "Operating margin", kind: "rate", low: 0, high: 0 },
  { id: "priorYearProfit", section: "Profit", label: "Operating profit, prior year", kind: "input", low: 60_000, high: 240_000 },
];

/** The inputs of one seed: each input line's twelve months and its budget, in sen. */
interface Inputs {
  readonly months: ReadonlyMap<string, readonly number[]>;
  readonly budgets: ReadonlyMap<string, number>;
  readonly confidence: ReadonlyMap<string, NonNullable<RetailPnlLine["confidence"]>>;
}

/** Draws the inputs. A budget is the year's actuals and forecast within ±6 %, in whole ringgit. */
function inputsOf(random: SampleRandom): Inputs {
  const months = new Map<string, readonly number[]>();
  const budgets = new Map<string, number>();
  const confidence = new Map<string, NonNullable<RetailPnlLine["confidence"]>>();
  for (const line of LINES.filter((candidate): boolean => candidate.kind === "input")) {
    const amounts = RETAIL_PNL_MONTHS.map((): number => roundMoneyBetween(random, line.low, line.high));
    const yearRinggit = amounts.reduce((sum, amount): number => sum + amount, 0) / SEN_PER_RINGGIT;
    months.set(line.id, amounts);
    // Prior-year profit is a comparison line: it has no budget.
    if (line.id !== "priorYearProfit") {
      budgets.set(line.id, Math.round(yearRinggit * random.decimal(0.94, 1.06, 2)) * SEN_PER_RINGGIT);
    }
    confidence.set(line.id, random.pick(["High", "Medium", "Low"]));
  }
  return { months, budgets, confidence };
}

/** The lines with their inputs. */
function linesOf(inputs: Inputs): RetailPnlLine[] {
  return LINES.map((line): RetailPnlLine => {
    const amounts = inputs.months.get(line.id);
    return {
      id: line.id,
      section: line.section,
      label: line.label,
      kind: line.kind,
      format: line.kind === "rate" ? "percentage" : "currency",
      editable: line.kind === "input",
      months: Object.fromEntries(
        RETAIL_PNL_MONTHS.map((month, index): [string, number | null] => [month, amounts?.at(index) ?? null]),
      ),
      budget: inputs.budgets.get(line.id) ?? null,
      confidence: inputs.confidence.get(line.id) ?? null,
    };
  });
}

/** A line's typed months, in sen: none for a formula line. */
function monthsOf(inputs: Inputs, lineId: string): readonly number[] {
  return inputs.months.get(lineId) ?? [];
}

/** The sum of an input line's months, in sen. */
function yearOf(inputs: Inputs, lineId: string): number {
  return monthsOf(inputs, lineId).reduce((sum, amount): number => sum + amount, 0);
}

/** An amount in sen as ringgit, the unit a spreadsheet holds money in. */
function ringgitOf(sen: number): number {
  return sen / SEN_PER_RINGGIT;
}

/** Writes one column of the computed lines (a month, the full year or the budget). */
function writeComputed(sheet: SampleSheet, column: string): void {
  const at = (rowId: string): string => sheet.address(rowId, column);
  sheet.formula("netRevenue", column, `=SUM(${sheet.range("storeSales", column, "wholesale", column)})`);
  sheet.formula("costOfSales", column, `=SUM(${sheet.range("merchandise", column, "shrinkage", column)})`);
  sheet.formula("grossMargin", column, `=${at("netRevenue")}-${at("costOfSales")}`);
  sheet.formula("grossMarginRate", column, `=ROUND(${at("grossMargin")}/${at("netRevenue")}*100,1)`);
  sheet.formula("opex", column, `=SUM(${sheet.range("payroll", column, "utilities", column)})`);
  sheet.formula("operatingProfit", column, `=${at("grossMargin")}-${at("opex")}`);
  sheet.formula("operatingMargin", column, `=ROUND(${at("operatingProfit")}/${at("netRevenue")}*100,1)`);
}

/** The workbook: one "Outlook" sheet of the lines, the months, the full year, the budget and the variance. */
function workbookOf(random: SampleRandom): SampleWorkbook {
  const inputs = inputsOf(random);
  const sheet = new SampleSheet(
    "outlook",
    "Outlook",
    LINES.map((line): string => line.id),
    ["label", ...RETAIL_PNL_MONTHS, ...TOTAL_COLUMNS],
  );
  for (const line of LINES) {
    sheet.text(line.id, "label", line.label);
    monthsOf(inputs, line.id).forEach((amount, index): void => {
      sheet.number(line.id, RETAIL_PNL_MONTHS[index], ringgitOf(amount));
    });
    const budget = inputs.budgets.get(line.id);
    if (budget !== undefined) {
      sheet.number(line.id, "budget", ringgitOf(budget));
    }
    if (line.kind === "input") {
      sheet.formula(line.id, "fullYear", `=SUM(${sheet.range(line.id, FIRST_MONTH, line.id, LAST_MONTH)})`);
    }
  }
  for (const column of [...RETAIL_PNL_MONTHS, "fullYear", "budget"]) {
    writeComputed(sheet, column);
  }
  // Variance against budget: money for money lines, points for the rates. Prior-year profit has no budget.
  for (const line of LINES.filter((candidate): boolean => candidate.id !== "priorYearProfit")) {
    const difference = `${sheet.address(line.id, "fullYear")}-${sheet.address(line.id, "budget")}`;
    sheet.formula(line.id, "variance", line.kind === "rate" ? `=ROUND(${difference},1)` : `=${difference}`);
  }

  const revenue = yearOf(inputs, "storeSales") + yearOf(inputs, "onlineSales") + yearOf(inputs, "wholesale");
  const cost = yearOf(inputs, "merchandise") + yearOf(inputs, "freight") + yearOf(inputs, "shrinkage");
  const opex = yearOf(inputs, "payroll") + yearOf(inputs, "rent") + yearOf(inputs, "marketing") + yearOf(inputs, "utilities");
  const revenueLines = new Set(["storeSales", "onlineSales", "wholesale"]);
  const budgetRevenue = [...inputs.budgets]
    .filter(([lineId]): boolean => revenueLines.has(lineId))
    .reduce((sum, [, budget]): number => sum + budget, 0);
  sheet
    .check("netRevenue", "fullYear", "Full-year net revenue", ringgitOf(revenue))
    .check("grossMargin", "fullYear", "Full-year gross margin", ringgitOf(revenue - cost))
    .check("operatingProfit", "fullYear", "Full-year operating profit", ringgitOf(revenue - cost - opex))
    .check("netRevenue", "variance", "Net revenue against budget", ringgitOf(revenue - budgetRevenue))
    .check("grossMarginRate", "fullYear", "Full-year gross margin rate", Math.round(((revenue - cost) / revenue) * 1000) / 10);
  return sampleWorkbook([sheet]);
}

/** Scenario 15's dataset: the lines (sections, kinds, typed inputs, confidence) and the workbook. */
export const retailPnlOutlookDataset = defineSampleDataset<RetailPnlLine>({
  scenario: {
    id: "retail-pnl-outlook",
    number: "15",
    title: "Retail P&L Outlook",
    catalogue: "advanced",
    entry: "Spreadsheet",
    preset: "planning",
  },
  mode: "eager",
  rowSchema: RetailPnlLineSchema,
  rowId: (line): string => line.id,
  defaultSize: LINES.length,
  maxSize: LINES.length,
  columns: [
    { id: "label", header: "Line", renderer: "text", pin: "left" },
    {
      id: "months",
      header: "Month",
      renderer: "currency",
      format: { type: "currency", currency: SAMPLE_CURRENCY },
      editable: true,
      repeat: "RETAIL_PNL_MONTHS",
    },
    { id: "budget", header: "Budget", renderer: "currency", format: { type: "currency", currency: SAMPLE_CURRENCY } },
    { id: "confidence", header: "Confidence", renderer: "badge", editable: true },
  ],
  generate: (random, size): RetailPnlLine[] => linesOf(inputsOf(random.fork("workbook"))).slice(0, size),
  workbook: workbookOf,
});
