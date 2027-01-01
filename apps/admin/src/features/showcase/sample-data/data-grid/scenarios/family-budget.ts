// Scenario 28, Family Budget: a household's income, bills, expenses, savings and debt rails, with typed plan and
// actual cells per month, as a workbook of fourteen sheets. Each month has its own sheet ("Jan" … "Dec"): plan and
// actual for every line, subtotals per rail, the variance and the month's cash flow. January to September hold typed
// actuals; October to December forecast the plan (`=plan`). "Year" adds the months up with sheet-qualified references
// (`=Jan!B3+Feb!B3+…`), and "NetWorth" is the calculator: opening balances moved by the year's savings and repayments.
// The dataset's rows are the lines, with their typed inputs and a twelve-month cash-flow trend. Money is in sen.

import { z } from "zod";

import { defineSampleDataset, type SampleKpiInput } from "../toolkit/sample-dataset";
import type { SampleRandom } from "../toolkit/sample-random";
import { SAMPLE_MONTHS } from "../toolkit/sample-time";
import { roundMoneyBetween, SAMPLE_CURRENCY, SEN_PER_RINGGIT, sumMinorUnits } from "../toolkit/sample-values";
import { SampleSheet, sampleWorkbook, type SampleWorkbook } from "../toolkit/sample-workbook";

/** The month columns of the rows, `2026-01` … `2026-12`. */
export const FAMILY_BUDGET_MONTHS: readonly string[] = SAMPLE_MONTHS.map((month): string => month.id);
/** How many months have typed actuals; the rest forecast the plan. */
export const FAMILY_BUDGET_ACTUAL_MONTHS = 9;

/** A rail. */
type Rail = "Income" | "Bills" | "Expenses" | "Savings" | "Debt";

/** One rail's input lines, each with the range of its monthly plan in ringgit. */
const RAILS: readonly {
  readonly rail: Rail;
  readonly id: string;
  readonly lines: readonly { readonly id: string; readonly label: string; readonly min: number; readonly max: number }[];
}[] = [
  {
    rail: "Income",
    id: "income",
    lines: [
      { id: "salary", label: "Salaries", min: 9000, max: 14_000 },
      { id: "sideIncome", label: "Side income", min: 300, max: 1500 },
    ],
  },
  {
    rail: "Bills",
    id: "bills",
    lines: [
      { id: "housing", label: "Home loan", min: 2200, max: 3200 },
      { id: "utilities", label: "Electricity and water", min: 250, max: 450 },
      { id: "internet", label: "Internet and phones", min: 150, max: 300 },
      { id: "insurance", label: "Insurance", min: 300, max: 700 },
    ],
  },
  {
    rail: "Expenses",
    id: "expenses",
    lines: [
      { id: "groceries", label: "Groceries", min: 1200, max: 1800 },
      { id: "transport", label: "Fuel and tolls", min: 400, max: 800 },
      { id: "dining", label: "Eating out", min: 300, max: 900 },
      { id: "schooling", label: "School and tuition", min: 400, max: 1200 },
    ],
  },
  {
    rail: "Savings",
    id: "savings",
    lines: [
      { id: "emergencyFund", label: "Emergency fund", min: 300, max: 800 },
      { id: "retirement", label: "Retirement top-up", min: 200, max: 600 },
      { id: "investments", label: "Unit trusts", min: 200, max: 700 },
    ],
  },
  {
    rail: "Debt",
    id: "debt",
    lines: [
      { id: "carLoan", label: "Car loan", min: 700, max: 1100 },
      { id: "creditCard", label: "Credit card", min: 200, max: 600 },
    ],
  },
];

/** One line of the budget. `plan` and `actual` hold the typed inputs in sen (null where the cell is a formula). */
export const FamilyBudgetLineSchema = z.object({
  id: z.string(),
  rail: z.enum(["Income", "Bills", "Expenses", "Savings", "Debt"]).nullable(),
  label: z.string(),
  kind: z.enum(["rail", "input", "subtotal", "total"]),
  plan: z.record(z.string(), z.int().nullable()),
  actual: z.record(z.string(), z.int().nullable()),
  trend: z.array(z.int()).length(12),
});

/** One line. */
export type FamilyBudgetLine = z.output<typeof FamilyBudgetLineSchema>;

/** One input line's drawn plan and actuals, month by month, in sen. */
interface DrawnLine {
  readonly id: string;
  readonly label: string;
  readonly rail: Rail;
  readonly plan: readonly number[];
  /** Typed actuals, then the plan for the forecast months. */
  readonly outcome: readonly number[];
}

/** The opening balances of the net-worth calculator, in sen. */
interface Openings {
  readonly cash: number;
  readonly emergencyFund: number;
  readonly retirement: number;
  readonly investments: number;
  readonly home: number;
  readonly car: number;
  readonly homeLoan: number;
  readonly carLoan: number;
  readonly creditCard: number;
}

/** A drawn household. */
interface Household {
  readonly lines: readonly DrawnLine[];
  readonly openings: Openings;
}

/** Whole ringgit, as sen. */
function wholeRinggit(sen: number): number {
  return Math.round(sen / SEN_PER_RINGGIT) * SEN_PER_RINGGIT;
}

/** The household, drawn once per seed for both the rows and the workbook. */
function householdOf(random: SampleRandom): Household {
  const lines = RAILS.flatMap((rail): DrawnLine[] =>
    rail.lines.map((line): DrawnLine => {
      const base = roundMoneyBetween(random, line.min, line.max);
      const plan = FAMILY_BUDGET_MONTHS.map((): number => wholeRinggit(base * random.decimal(0.95, 1.05, 2)));
      const outcome = plan.map((amount, month): number =>
        month < FAMILY_BUDGET_ACTUAL_MONTHS ? wholeRinggit(amount * random.decimal(0.85, 1.15, 2)) : amount,
      );
      return { id: line.id, label: line.label, rail: rail.rail, plan, outcome };
    }),
  );
  return {
    lines,
    openings: {
      cash: roundMoneyBetween(random, 2000, 12_000),
      emergencyFund: roundMoneyBetween(random, 5000, 30_000),
      retirement: roundMoneyBetween(random, 40_000, 220_000),
      investments: roundMoneyBetween(random, 5000, 60_000),
      home: roundMoneyBetween(random, 450_000, 900_000),
      car: roundMoneyBetween(random, 40_000, 120_000),
      homeLoan: roundMoneyBetween(random, 250_000, 600_000),
      carLoan: roundMoneyBetween(random, 20_000, 80_000),
      creditCard: roundMoneyBetween(random, 1000, 8000),
    },
  };
}

/** Which way a rail moves the cash flow. */
function signOf(rail: Rail): number {
  return rail === "Income" ? 1 : -1;
}

/** A rail's monthly totals. */
function railTotals(lines: readonly DrawnLine[], rail: Rail): number[] {
  const own = lines.filter((line): boolean => line.rail === rail);
  return FAMILY_BUDGET_MONTHS.map((_, month): number => sumMinorUnits(own.map((line): number => line.outcome[month])));
}

/** The cash flow, month by month. */
function cashFlowOf(lines: readonly DrawnLine[]): number[] {
  return FAMILY_BUDGET_MONTHS.map((_, month): number =>
    sumMinorUnits(lines.map((line): number => signOf(line.rail) * line.outcome[month])),
  );
}

/** A record of the twelve months. */
function monthly(values: (month: number) => number | null): Record<string, number | null> {
  return Object.fromEntries(FAMILY_BUDGET_MONTHS.map((id, month): [string, number | null] => [id, values(month)]));
}

/** The rows: per rail, its heading, its lines and its subtotal; then the cash flow. */
function linesOf(household: Household): FamilyBudgetLine[] {
  const empty = monthly((): null => null);
  const rows = RAILS.flatMap((rail): FamilyBudgetLine[] => [
    {
      id: rail.id,
      rail: rail.rail,
      label: rail.rail,
      kind: "rail",
      plan: empty,
      actual: empty,
      trend: railTotals(household.lines, rail.rail),
    },
    ...household.lines
      .filter((line): boolean => line.rail === rail.rail)
      .map((line): FamilyBudgetLine => ({
        id: line.id,
        rail: line.rail,
        label: line.label,
        kind: "input",
        plan: monthly((month): number => line.plan[month]),
        actual: monthly((month): number | null => (month < FAMILY_BUDGET_ACTUAL_MONTHS ? line.outcome[month] : null)),
        trend: [...line.outcome],
      })),
    {
      id: `${rail.id}Total`,
      rail: rail.rail,
      label: `Total ${rail.rail.toLowerCase()}`,
      kind: "subtotal",
      plan: empty,
      actual: empty,
      trend: railTotals(household.lines, rail.rail),
    },
  ]);
  return [
    ...rows,
    {
      id: "cashFlow",
      rail: null,
      label: "Cash flow",
      kind: "total",
      plan: empty,
      actual: empty,
      trend: cashFlowOf(household.lines),
    },
  ];
}

/** One month's sheet: plan and actual per line, subtotals, variance and cash flow. */
function monthSheet(household: Household, lineIds: readonly string[], month: number): SampleSheet {
  const label = SAMPLE_MONTHS[month].label;
  const sheet = new SampleSheet(`m${String(month + 1).padStart(2, "0")}`, label, lineIds, [
    "label",
    "plan",
    "actual",
    "variance",
  ]);
  for (const line of household.lines) {
    sheet.text(line.id, "label", line.label).money(line.id, "plan", line.plan[month]);
    if (month < FAMILY_BUDGET_ACTUAL_MONTHS) {
      sheet.money(line.id, "actual", line.outcome[month]);
    } else {
      sheet.formula(line.id, "actual", `=${sheet.address(line.id, "plan")}`);
    }
  }
  for (const rail of RAILS) {
    const ids = rail.lines.map((line): string => line.id);
    const [first] = ids;
    const last = ids[ids.length - 1];
    sheet.text(rail.id, "label", rail.rail).text(`${rail.id}Total`, "label", `Total ${rail.rail.toLowerCase()}`);
    for (const column of ["plan", "actual"]) {
      sheet.formula(`${rail.id}Total`, column, `=SUM(${sheet.range(first, column, last, column)})`);
    }
  }
  sheet.text("cashFlow", "label", "Cash flow");
  for (const column of ["plan", "actual"]) {
    const total = (railId: string): string => sheet.address(`${railId}Total`, column);
    sheet.formula(
      "cashFlow",
      column,
      `=${total("income")}-${total("bills")}-${total("expenses")}-${total("savings")}-${total("debt")}`,
    );
  }
  for (const id of lineIds.filter((candidate): boolean => !RAILS.some((rail): boolean => rail.id === candidate))) {
    sheet.formula(id, "variance", `=${sheet.address(id, "actual")}-${sheet.address(id, "plan")}`);
  }
  return sheet;
}

/** The year: every line's plan and actual added up across the month sheets. */
function yearSheet(months: readonly SampleSheet[], lineIds: readonly string[]): SampleSheet {
  const sheet = new SampleSheet("year", "Year", lineIds, ["label", "plan", "actual", "variance"]);
  const [january] = months;
  for (const id of lineIds) {
    const heading = RAILS.find((rail): boolean => rail.id === id);
    if (heading !== undefined) {
      sheet.text(id, "label", heading.rail);
      continue;
    }
    sheet.formula(id, "label", `=${january.name}!${january.address(id, "label")}`);
    for (const column of ["plan", "actual"]) {
      sheet.formula(id, column, `=${months.map((month): string => `${month.name}!${month.address(id, column)}`).join("+")}`);
    }
    sheet.formula(id, "variance", `=${sheet.address(id, "actual")}-${sheet.address(id, "plan")}`);
  }
  return sheet;
}

/** The net-worth calculator: openings, moved by the year's savings and repayments. */
function netWorthSheet(household: Household, year: SampleSheet): SampleSheet {
  const rows = [
    "cash",
    "emergencyFund",
    "retirement",
    "investments",
    "home",
    "car",
    "assets",
    "homeLoan",
    "carLoan",
    "creditCard",
    "liabilities",
    "netWorth",
  ];
  const sheet = new SampleSheet("net-worth", "NetWorth", rows, ["label", "opening", "closing"]);
  const yearActual = (id: string): string => `Year!${year.address(id, "actual")}`;
  const { openings } = household;
  const labels: readonly [string, string, number, string][] = [
    ["cash", "Cash", openings.cash, `+${yearActual("cashFlow")}`],
    ["emergencyFund", "Emergency fund", openings.emergencyFund, `+${yearActual("emergencyFund")}`],
    ["retirement", "Retirement", openings.retirement, `+${yearActual("retirement")}`],
    ["investments", "Unit trusts", openings.investments, `+${yearActual("investments")}`],
    ["home", "Home", openings.home, ""],
    ["car", "Car", openings.car, ""],
    ["homeLoan", "Home loan", openings.homeLoan, `-ROUND(${yearActual("housing")}*0.4,2)`],
    ["carLoan", "Car loan", openings.carLoan, `-${yearActual("carLoan")}`],
    ["creditCard", "Credit card", openings.creditCard, `-${yearActual("creditCard")}`],
  ];
  for (const [id, label, opening, move] of labels) {
    sheet
      .text(id, "label", label)
      .money(id, "opening", opening)
      .formula(id, "closing", `=${sheet.address(id, "opening")}${move}`);
  }
  sheet
    .text("assets", "label", "Total assets")
    .formula("assets", "closing", `=SUM(${sheet.range("cash", "closing", "car", "closing")})`)
    .text("liabilities", "label", "Total liabilities")
    .formula("liabilities", "closing", `=SUM(${sheet.range("homeLoan", "closing", "creditCard", "closing")})`)
    .text("netWorth", "label", "Net worth")
    .formula("netWorth", "closing", `=${sheet.address("assets", "closing")}-${sheet.address("liabilities", "closing")}`);
  return sheet;
}

/** The workbook, and the values it must work out to. */
function workbookOf(random: SampleRandom): SampleWorkbook {
  const household = householdOf(random);
  const lineIds = linesOf(household).map((line): string => line.id);
  const months = FAMILY_BUDGET_MONTHS.map((_, month): SampleSheet => monthSheet(household, lineIds, month));
  const year = yearSheet(months, lineIds);
  const netWorth = netWorthSheet(household, year);
  const outcomeOf = (id: string): number =>
    sumMinorUnits(household.lines.filter((line): boolean => line.id === id).flatMap((line): number[] => [...line.outcome]));
  const income = sumMinorUnits(
    household.lines.filter((line): boolean => line.rail === "Income").flatMap((line): number[] => [...line.plan]),
  );
  const cashFlow = sumMinorUnits(cashFlowOf(household.lines));
  const { openings } = household;
  const assets =
    openings.cash +
    cashFlow +
    openings.emergencyFund +
    outcomeOf("emergencyFund") +
    openings.retirement +
    outcomeOf("retirement") +
    openings.investments +
    outcomeOf("investments") +
    openings.home +
    openings.car;
  const liabilities =
    openings.homeLoan -
    Math.round(outcomeOf("housing") * 0.4) +
    openings.carLoan -
    outcomeOf("carLoan") +
    openings.creditCard -
    outcomeOf("creditCard");
  year
    .moneyCheck("incomeTotal", "plan", "Planned income for the year", income)
    .moneyCheck("cashFlow", "actual", "Cash flow for the year", cashFlow);
  netWorth
    .moneyCheck("assets", "closing", "Assets at the end of the year", assets)
    .moneyCheck("netWorth", "closing", "Net worth at the end of the year", assets - liabilities);
  return sampleWorkbook([...months, year, netWorth]);
}

/** The KPIs: planned and actual-or-forecast cash flow for the year, and the savings rate. */
function kpis(rows: readonly FamilyBudgetLine[]): SampleKpiInput[] {
  const trendOf = (id: string): number =>
    sumMinorUnits(rows.filter((row): boolean => row.id === id).flatMap((row): number[] => row.trend));
  const income = trendOf("incomeTotal");
  const savings = trendOf("savingsTotal");
  return [
    {
      id: "income",
      label: "Income this year",
      format: { type: "currency", currency: SAMPLE_CURRENCY },
      value: { current: income },
    },
    {
      id: "cashFlow",
      label: "Cash flow this year",
      format: { type: "currency", currency: SAMPLE_CURRENCY },
      value: { current: trendOf("cashFlow") },
    },
    {
      id: "savingsRate",
      label: "Savings rate",
      format: { type: "percentage" },
      value: { current: income === 0 ? 0 : Math.round((savings / income) * 1000) / 10, target: 15 },
    },
  ];
}

/** Scenario 28's dataset: the lines and the workbook. */
export const familyBudgetDataset = defineSampleDataset<FamilyBudgetLine>({
  scenario: {
    id: "family-budget",
    number: "28",
    title: "Family Budget",
    catalogue: "advanced",
    entry: "Spreadsheet",
    preset: "planning",
  },
  mode: "eager",
  rowSchema: FamilyBudgetLineSchema,
  rowId: (line): string => line.id,
  defaultSize: 26,
  maxSize: 26,
  columns: [
    { id: "label", header: "Line", renderer: "text", pin: "left" },
    {
      id: "plan",
      header: "Plan",
      renderer: "currency",
      format: { type: "currency", currency: SAMPLE_CURRENCY },
      editable: true,
      aggregation: "sum",
      repeat: "FAMILY_BUDGET_MONTHS",
    },
    {
      id: "actual",
      header: "Actual",
      renderer: "currency",
      format: { type: "currency", currency: SAMPLE_CURRENCY },
      editable: true,
      aggregation: "sum",
      repeat: "FAMILY_BUDGET_MONTHS",
    },
    { id: "trend", header: "Cash-flow trend", renderer: "sparkline", variant: "line" },
  ],
  generate: (random, size): FamilyBudgetLine[] => linesOf(householdOf(random.fork("workbook"))).slice(0, size),
  kpis,
  workbook: workbookOf,
});
