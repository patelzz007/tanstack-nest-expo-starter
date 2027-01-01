// Scenario 7, Fourplex Pro Forma: a four-unit rental's income, expenses and returns over 20 years, as a workbook.
// The "Assumptions" sheet holds the blue input cells (named ranges: Units, Rent, RentGrowth, Vacancy, ExpenseGrowth,
// Equity, DebtService); the "Pro Forma" sheet works out every year from them, with subtotal rows and a cumulative ROI
// row for the pinned footer. The horizon picker shows 5, 10, 15 or 20 of the year columns. The lines hold money in
// sen, as the currency renderer reads it; the workbook holds it in ringgit, as a spreadsheet does (major units, as in
// Excel), and its growth formulas round to whole sen (two decimals).

import type { FormulaNameDefinition } from "@repo/ui-kit-logic";
import { z } from "zod";

import { defineSampleDataset } from "../toolkit/sample-dataset";
import type { SampleRandom } from "../toolkit/sample-random";
import { moneyBetween, roundMoneyBetween, SAMPLE_CURRENCY, SEN_PER_RINGGIT } from "../toolkit/sample-values";
import { SampleSheet, sampleWorkbook, type SampleWorkbook } from "../toolkit/sample-workbook";

/** The year columns: `y1` … `y20`. */
export const FOURPLEX_YEARS: readonly string[] = Array.from({ length: 20 }, (_, index): string => `y${String(index + 1)}`);
/** The horizons the picker offers, in years. */
export const FOURPLEX_HORIZONS: readonly number[] = [5, 10, 15, 20];

/** What a line is: a heading of a folding section, a typed input, a worked-out line, a subtotal or the ROI footer. */
const LineKindSchema = z.enum(["section", "input", "computed", "subtotal", "total"]);

/** One line of the pro forma. `years` holds the typed inputs in sen (null where the cell is a formula). */
export const FourplexLineSchema = z.object({
  id: z.string(),
  section: z.enum(["Income", "Expenses", "Returns"]),
  label: z.string(),
  kind: LineKindSchema,
  format: z.enum(["currency", "percentage", "none"]),
  editable: z.boolean(),
  years: z.record(z.string(), z.int().nullable()),
});

/** One line. */
export type FourplexLine = z.output<typeof FourplexLineSchema>;

/** The lines, in sheet order: a definition without the inputs, which are drawn per seed. */
interface LineDefinition {
  readonly id: string;
  readonly section: FourplexLine["section"];
  readonly label: string;
  readonly kind: FourplexLine["kind"];
  readonly format: FourplexLine["format"];
}

const LINES: readonly LineDefinition[] = [
  { id: "income", section: "Income", label: "Income", kind: "section", format: "none" },
  { id: "grossRent", section: "Income", label: "Gross rent", kind: "computed", format: "currency" },
  { id: "vacancyLoss", section: "Income", label: "Vacancy loss", kind: "computed", format: "currency" },
  { id: "otherIncome", section: "Income", label: "Parking and laundry", kind: "input", format: "currency" },
  { id: "effectiveIncome", section: "Income", label: "Effective gross income", kind: "subtotal", format: "currency" },
  { id: "expenses", section: "Expenses", label: "Expenses", kind: "section", format: "none" },
  { id: "assessment", section: "Expenses", label: "Assessment and quit rent", kind: "input", format: "currency" },
  { id: "insurance", section: "Expenses", label: "Insurance", kind: "input", format: "currency" },
  { id: "maintenance", section: "Expenses", label: "Repairs and maintenance", kind: "input", format: "currency" },
  { id: "management", section: "Expenses", label: "Property management", kind: "input", format: "currency" },
  { id: "utilities", section: "Expenses", label: "Common utilities", kind: "input", format: "currency" },
  { id: "totalExpenses", section: "Expenses", label: "Total expenses", kind: "subtotal", format: "currency" },
  { id: "returns", section: "Returns", label: "Returns", kind: "section", format: "none" },
  { id: "noi", section: "Returns", label: "Net operating income", kind: "subtotal", format: "currency" },
  { id: "debtService", section: "Returns", label: "Loan repayments", kind: "computed", format: "currency" },
  { id: "cashFlow", section: "Returns", label: "Cash flow", kind: "subtotal", format: "currency" },
  { id: "cumulativeCashFlow", section: "Returns", label: "Cumulative cash flow", kind: "computed", format: "currency" },
  { id: "roi", section: "Returns", label: "Total ROI", kind: "total", format: "percentage" },
];

/** The lines typed in year one. */
type YearOneLine = "otherIncome" | "assessment" | "insurance" | "maintenance" | "management" | "utilities";

const EXPENSE_LINES: readonly YearOneLine[] = ["assessment", "insurance", "maintenance", "management", "utilities"];

/** The assumptions, drawn once per seed. */
interface Assumptions {
  readonly units: number;
  /** Monthly rent per unit, in sen. */
  readonly rent: number;
  readonly rentGrowth: number;
  readonly vacancy: number;
  readonly expenseGrowth: number;
  readonly equity: number;
  /** Yearly loan repayments, in sen. */
  readonly debtService: number;
  /** Year one's typed inputs, in sen, by line id. */
  readonly yearOne: Readonly<Record<YearOneLine, number>>;
}

/** The assumptions and year one's inputs. */
function assumptionsOf(random: SampleRandom): Assumptions {
  const yearOne = {
    otherIncome: roundMoneyBetween(random, 1200, 4800),
    assessment: roundMoneyBetween(random, 1800, 3600),
    insurance: roundMoneyBetween(random, 900, 2400),
    maintenance: roundMoneyBetween(random, 2400, 7200),
    management: roundMoneyBetween(random, 3000, 6000),
    utilities: roundMoneyBetween(random, 1200, 3000),
  };
  return {
    units: 4,
    rent: roundMoneyBetween(random, 1400, 2600),
    rentGrowth: random.pick([0.02, 0.025, 0.03, 0.035]),
    // Rates whose product with a year's rent never ends in exactly half a sen, so ROUND and Math.round agree.
    vacancy: random.pick([0.04, 0.06, 0.08]),
    expenseGrowth: random.pick([0.02, 0.03, 0.04]),
    equity: roundMoneyBetween(random, 250_000, 450_000),
    debtService: moneyBetween(random, 36_000, 60_000),
    yearOne,
  };
}

/** The lines with year one's inputs (every other year of an input line grows by formula). */
function linesOf(assumptions: Assumptions): FourplexLine[] {
  return LINES.map((line): FourplexLine => {
    const first = new Map(Object.entries(assumptions.yearOne)).get(line.id);
    const years = Object.fromEntries(
      FOURPLEX_YEARS.map((year): [string, number | null] => [year, year === "y1" && first !== undefined ? first : null]),
    );
    return { ...line, editable: line.kind === "input", years };
  });
}

/** An amount in sen as ringgit, the unit a spreadsheet holds money in. */
function ringgitOf(sen: number): number {
  return sen / SEN_PER_RINGGIT;
}

/** The named ranges of the assumptions sheet. */
function namesOf(sheet: SampleSheet): FormulaNameDefinition[] {
  return ["units", "rent", "rentGrowth", "vacancy", "expenseGrowth", "equity", "debtService"].map(
    (rowId): FormulaNameDefinition => ({
      name: rowId.charAt(0).toUpperCase() + rowId.slice(1),
      sheetId: sheet.id,
      reference: sheet.address(rowId, "value", "both"),
    }),
  );
}

/** The workbook: assumptions, and the pro forma worked out from them. */
function workbookOf(random: SampleRandom): SampleWorkbook {
  const assumptions = assumptionsOf(random);
  const inputs = new SampleSheet(
    "assumptions",
    "Assumptions",
    ["units", "rent", "rentGrowth", "vacancy", "expenseGrowth", "equity", "debtService"],
    ["label", "value"],
  );
  inputs
    .text("units", "label", "Units")
    .number("units", "value", assumptions.units)
    .text("rent", "label", "Monthly rent per unit")
    .number("rent", "value", ringgitOf(assumptions.rent))
    .text("rentGrowth", "label", "Rent growth a year")
    .number("rentGrowth", "value", assumptions.rentGrowth)
    .text("vacancy", "label", "Vacancy")
    .number("vacancy", "value", assumptions.vacancy)
    .text("expenseGrowth", "label", "Expense growth a year")
    .number("expenseGrowth", "value", assumptions.expenseGrowth)
    .text("equity", "label", "Equity invested")
    .number("equity", "value", ringgitOf(assumptions.equity))
    .text("debtService", "label", "Loan repayments a year")
    .number("debtService", "value", ringgitOf(assumptions.debtService));

  const sheet = new SampleSheet(
    "pro-forma",
    "Pro Forma",
    LINES.map((line): string => line.id),
    ["label", ...FOURPLEX_YEARS],
  );
  for (const line of LINES) {
    sheet.text(line.id, "label", line.label);
  }
  FOURPLEX_YEARS.forEach((year, index): void => {
    const previous = FOURPLEX_YEARS[index - 1];
    const at = (rowId: string, column: string = year): string => sheet.address(rowId, column);
    if (previous === undefined) {
      sheet.formula("grossRent", year, "=Units*Rent*12");
      for (const [rowId, amount] of Object.entries(assumptions.yearOne)) {
        sheet.number(rowId, year, ringgitOf(amount));
      }
      sheet.formula("cumulativeCashFlow", year, `=${at("cashFlow")}`);
    } else {
      sheet.formula("grossRent", year, `=ROUND(${at("grossRent", previous)}*(1+RentGrowth),2)`);
      sheet.formula("otherIncome", year, `=ROUND(${at("otherIncome", previous)}*(1+RentGrowth),2)`);
      for (const rowId of EXPENSE_LINES) {
        sheet.formula(rowId, year, `=ROUND(${at(rowId, previous)}*(1+ExpenseGrowth),2)`);
      }
      sheet.formula("cumulativeCashFlow", year, `=${at("cumulativeCashFlow", previous)}+${at("cashFlow")}`);
    }
    sheet.formula("vacancyLoss", year, `=ROUND(-${at("grossRent")}*Vacancy,2)`);
    sheet.formula("effectiveIncome", year, `=SUM(${sheet.range("grossRent", year, "otherIncome", year)})`);
    sheet.formula("totalExpenses", year, `=SUM(${sheet.range("assessment", year, "utilities", year)})`);
    sheet.formula("noi", year, `=${at("effectiveIncome")}-${at("totalExpenses")}`);
    sheet.formula("debtService", year, "=DebtService");
    sheet.formula("cashFlow", year, `=${at("noi")}-${at("debtService")}`);
    sheet.formula("roi", year, `=ROUND(${at("cumulativeCashFlow")}/Equity*100,2)`);
  });

  // Year one, worked out here the same way in sen, so the workbook states (in ringgit) what the engine must find.
  const grossRent = assumptions.units * assumptions.rent * 12;
  const income = grossRent - Math.round(grossRent * assumptions.vacancy) + assumptions.yearOne.otherIncome;
  const expenses = EXPENSE_LINES.reduce((sum, rowId): number => sum + assumptions.yearOne[rowId], 0);
  sheet
    .check("grossRent", "y1", "Year 1 gross rent", ringgitOf(grossRent))
    .check("effectiveIncome", "y1", "Year 1 effective gross income", ringgitOf(income))
    .check("totalExpenses", "y1", "Year 1 total expenses", ringgitOf(expenses))
    .check("cashFlow", "y1", "Year 1 cash flow", ringgitOf(income - expenses - assumptions.debtService))
    .check(
      "roi",
      "y1",
      "Year 1 ROI",
      Math.round(((income - expenses - assumptions.debtService) / assumptions.equity) * 10_000) / 100,
    );
  return sampleWorkbook([inputs, sheet], namesOf(inputs));
}

/** Scenario 7's dataset: the lines (sections, kinds, year one's inputs) and the workbook. */
export const fourplexProFormaDataset = defineSampleDataset<FourplexLine>({
  scenario: {
    id: "fourplex-pro-forma",
    number: "7",
    title: "Fourplex Pro Forma",
    catalogue: "advanced",
    entry: "Spreadsheet",
    preset: "planning",
  },
  mode: "eager",
  rowSchema: FourplexLineSchema,
  rowId: (line): string => line.id,
  defaultSize: LINES.length,
  maxSize: LINES.length,
  columns: [
    { id: "label", header: "Line", renderer: "text", pin: "left" },
    {
      id: "years",
      header: "Year",
      renderer: "currency",
      format: { type: "currency", currency: SAMPLE_CURRENCY },
      editable: true,
      repeat: "FOURPLEX_YEARS",
    },
  ],
  generate: (random, size): FourplexLine[] => linesOf(assumptionsOf(random.fork("workbook"))).slice(0, size),
  workbook: workbookOf,
});
