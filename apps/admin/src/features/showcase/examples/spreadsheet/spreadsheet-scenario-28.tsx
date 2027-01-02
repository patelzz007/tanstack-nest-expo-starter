// Scenario 28, Family Budget (PRESETS.md): a household's year in fourteen sheets. Each month ("Jan" to "Dec") holds a
// plan and an actual per line under the income, bills, expenses, savings and debt rails, with rail subtotals and the
// month's cash flow; October to December's actuals are the plan until typed (the forecast). "Year" adds every line
// up across the months with sheet references (`=Jan!B3+Feb!B3+…`), and "NetWorth" moves the openings by the year's
// cash flow, savings and repayments. Type an actual in any month and the year and the net worth follow.

import { SHOWCASE_CURRENCY, type ShowcaseWorkbook } from "@repo/contracts/showcase";
import {
  formatting,
  Spreadsheet,
  spreadsheetPreset,
  validation,
  type SpreadsheetColumn,
  type SpreadsheetFeature,
  type SpreadsheetSheetInput,
  type SpreadsheetValidationInput,
  type SpreadsheetValidationResult,
} from "@repo/ui/components/spreadsheet";
import * as React from "react";

import { useShowcaseWorkbookCommands, useShowcaseWorkbookSheet } from "@/features/showcase/application/showcase-workbook-sheet";
import { ScenarioKpiBand } from "@/features/showcase/examples/data-table/data-table-scenario-kit-16-30";
import {
  hintFormat,
  recordColumns,
  sheetInput,
  sheetOf,
  WORKBOOK_RECORDS,
  workbookRecordId,
  workbookSheets,
  type ColumnSpecBase,
  type SheetColumnSpec,
  type WorkbookColumnSpec,
  type WorkbookRecord,
  type WorkbookSheetView,
} from "@/features/showcase/examples/spreadsheet/spreadsheet-scenario-kit-19-28";
import {
  ScenarioWorkbookGate,
  SHEET_LOCALE,
  type LoadedScenarioWorkbook,
} from "@/features/showcase/examples/spreadsheet/spreadsheet-scenario-parts";
import type { ShowcaseColumnHint } from "@/features/showcase/utils/showcase-presentation";

/** The dataset the sheet reads: its workbook, key figures and column hints. */
const FAMILY_BUDGET_DATASET = "family-budget";
/** The records' sheet of the workbook: January. */
const JANUARY_SHEET = "m01";

/** Amounts in ringgit, as the records' sheet takes a format. */
const MONEY: WorkbookColumnSpec["format"] = { type: "currency", currency: SHOWCASE_CURRENCY };

/** The format the other sheets show money in: the one the dataset states for its amounts. */
type SheetMoney = SheetColumnSpec["format"];

/** A money column, in ringgit. */
function money(header: string, readOnly: boolean, format: SheetMoney): SheetColumnSpec {
  return { header, format, width: 140, type: "number", readOnly };
}

/** A month's columns, in `format`: the plan and actual are typed; the variance is worked out. */
function monthSpecs<TFormat>(format: TFormat): Map<string, ColumnSpecBase & { readonly format?: TFormat }> {
  return new Map<string, ColumnSpecBase & { readonly format?: TFormat }>([
    ["label", { header: "Line", width: 220, readOnly: true }],
    ["plan", { header: "Plan", format, width: 140, type: "number" }],
    ["actual", { header: "Actual", format, width: 140, type: "number" }],
    ["variance", { header: "Variance", format, width: 140, type: "number", readOnly: true }],
  ]);
}

/** January's columns, the records' sheet. */
const JANUARY_SPECS = monthSpecs(MONEY);
/** The year's columns: every one added up from the months. */
function yearSpecs(format: SheetMoney): Map<string, SheetColumnSpec> {
  return new Map<string, SheetColumnSpec>([
    ["label", { header: "Line", width: 220, readOnly: true }],
    ["plan", money("Plan for the year", true, format)],
    ["actual", money("Actual and forecast", true, format)],
    ["variance", money("Variance", true, format)],
  ]);
}

/** The net-worth calculator's columns: openings are typed; closings are worked out. */
function netWorthSpecs(format: SheetMoney): Map<string, SheetColumnSpec> {
  return new Map<string, SheetColumnSpec>([
    ["label", { header: "Item", width: 220, readOnly: true }],
    ["opening", money("At the start of the year", false, format)],
    ["closing", money("At the end of the year", true, format)],
  ]);
}

/** The column specs of a sheet other than January, by its id, with money in `format`. */
function specsOf(sheet: WorkbookSheetView, format: SheetMoney): ReadonlyMap<string, SheetColumnSpec> {
  switch (sheet.id) {
    case "year":
      return yearSpecs(format);
    case "net-worth":
      return netWorthSpecs(format);
    default:
      return monthSpecs(format);
  }
}

/**
 * What the Spreadsheet is given beside January's rows, which the API serves: January's columns, the other months,
 * the year and the net worth; `records` are January's rows as the description seeds them, in the sheet's order.
 */
export interface FamilyBudgetSheets {
  readonly records: readonly WorkbookRecord[];
  readonly columns: readonly SpreadsheetColumn<WorkbookRecord>[];
  readonly sheetName: string;
  readonly sheets: readonly SpreadsheetSheetInput[];
}

/** The household's workbook, as the Spreadsheet's props, its sheets in the workbook's order. */
export function familyBudgetSheets(workbook: ShowcaseWorkbook, hints: readonly ShowcaseColumnHint[]): FamilyBudgetSheets {
  const format = hintFormat(hints, "plan");
  const all = workbookSheets(workbook);
  const january = sheetOf(all, JANUARY_SHEET);
  const others = all.filter((sheet): boolean => sheet.id !== january.id);
  return {
    records: january.records,
    columns: recordColumns(january, JANUARY_SPECS),
    sheetName: january.name,
    sheets: others.map((sheet): SpreadsheetSheetInput => sheetInput(sheet, specsOf(sheet, format))),
  };
}

/** A plan, an actual or an opening is never negative. */
export function validateBudgetAmount(input: SpreadsheetValidationInput): SpreadsheetValidationResult {
  return Number(input.value) < 0 ? { ok: false, message: "An amount cannot be negative." } : { ok: true };
}

/** Every Spreadsheet feature, the amount rule, and a month that spends more than it earns in red. */
const FEATURES: readonly SpreadsheetFeature[] = [
  ...spreadsheetPreset().filter((feature): boolean => feature.id !== "formatting"),
  formatting({
    currency: SHOWCASE_CURRENCY,
    rules: [
      {
        id: "negative-cash-flow",
        columnId: "actual",
        condition: { kind: "threshold", operator: "lt", value: 0 },
        style: { tone: "danger", weight: "strong" },
      },
    ],
  }),
  validation({ validator: { validate: validateBudgetAmount } }),
];

/**
 * The budget: the year's key figures, then the workbook, opened on January. The tabs under the grid reach every month,
 * the year and the net-worth calculator. January's rows come from the API's workbook, in its order (the formulas name
 * cells by position), and every amount typed there is saved to it; the other tabs and the key figures come from the
 * dataset's description.
 */
export function SpreadsheetScenario28Example(): React.JSX.Element {
  return (
    <ScenarioWorkbookGate datasetId={FAMILY_BUDGET_DATASET} label="family budget">
      {(scenario: LoadedScenarioWorkbook): React.JSX.Element => <Scenario28Sheet scenario={scenario} />}
    </ScenarioWorkbookGate>
  );
}

/** The scenario's sheet, over its dataset's workbook. */
function Scenario28Sheet({ scenario }: { readonly scenario: LoadedScenarioWorkbook }): React.JSX.Element {
  const { workbook, kpis, hints } = scenario;
  const sheets = React.useMemo((): FamilyBudgetSheets => familyBudgetSheets(workbook, hints), [workbook, hints]);
  const source = useShowcaseWorkbookSheet(FAMILY_BUDGET_DATASET, JANUARY_SHEET, WORKBOOK_RECORDS);
  const saves = useShowcaseWorkbookCommands(FAMILY_BUDGET_DATASET, JANUARY_SHEET);
  return (
    <div className="flex w-full min-w-0 flex-col gap-4">
      <ScenarioKpiBand kpis={kpis} label="Family budget key figures" previousLabel="vs target" />
      <p className="text-sm text-muted-foreground">
        Type a month&apos;s actual and the Year and NetWorth tabs follow. Actuals are typed to September; October to December show
        the plan as the forecast. The key figures are the saved budget&apos;s.
      </p>
      <Spreadsheet
        source={source}
        commandPort={saves}
        columns={sheets.columns}
        getRowId={workbookRecordId}
        sheetName={sheets.sheetName}
        sheets={sheets.sheets}
        features={FEATURES}
        locale={SHEET_LOCALE}
        height={520}
        aria-label="Family budget"
      />
    </div>
  );
}
