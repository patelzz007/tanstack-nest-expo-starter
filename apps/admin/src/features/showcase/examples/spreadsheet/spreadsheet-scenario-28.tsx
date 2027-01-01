// Scenario 28, Family Budget (PRESETS.md): a household's year in fourteen sheets. Each month ("Jan" to "Dec") holds a
// plan and an actual per line under the income, bills, expenses, savings and debt rails, with rail subtotals and the
// month's cash flow; October to December's actuals are the plan until typed (the forecast). "Year" adds every line
// up across the months with sheet references (`=Jan!B3+Feb!B3+…`), and "NetWorth" moves the openings by the year's
// cash flow, savings and repayments. Type an actual in any month and the year and the net worth follow.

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

import { ScenarioKpiBand } from "@/features/showcase/examples/data-table/data-table-scenario-kit-16-30";
import {
  datasetWorkbook,
  hintFormat,
  recordColumns,
  sheetInput,
  sheetOf,
  workbookRecordId,
  workbookSheets,
  type ColumnSpecBase,
  type SheetColumnSpec,
  type WorkbookColumnSpec,
  type WorkbookRecord,
  type WorkbookSheetView,
} from "@/features/showcase/examples/spreadsheet/spreadsheet-scenario-kit-19-28";
import { familyBudgetDataset, SAMPLE_CURRENCY, SAMPLE_LOCALE } from "@/features/showcase/sample-data/data-grid";

/** Amounts in ringgit, as the records' sheet takes a format. */
const MONEY: WorkbookColumnSpec["format"] = { type: "currency", currency: SAMPLE_CURRENCY };
/** The same format as the other sheets take it: the one the dataset states for its amounts. */
const SHEET_MONEY = hintFormat(familyBudgetDataset.columns, "plan");

/** A money column, in ringgit. */
function money(header: string, readOnly: boolean): SheetColumnSpec {
  return { header, format: SHEET_MONEY, width: 140, type: "number", readOnly };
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
/** The other months' columns. */
const MONTH_SPECS = monthSpecs(SHEET_MONEY);

/** The year's columns: every one added up from the months. */
const YEAR_SPECS = new Map<string, SheetColumnSpec>([
  ["label", { header: "Line", width: 220, readOnly: true }],
  ["plan", money("Plan for the year", true)],
  ["actual", money("Actual and forecast", true)],
  ["variance", money("Variance", true)],
]);

/** The net-worth calculator's columns: openings are typed; closings are worked out. */
const NET_WORTH_SPECS = new Map<string, SheetColumnSpec>([
  ["label", { header: "Item", width: 220, readOnly: true }],
  ["opening", money("At the start of the year", false)],
  ["closing", money("At the end of the year", true)],
]);

/** The column specs of a sheet, by its id. */
function specsOf(sheet: WorkbookSheetView): ReadonlyMap<string, SheetColumnSpec> {
  switch (sheet.id) {
    case "year":
      return YEAR_SPECS;
    case "net-worth":
      return NET_WORTH_SPECS;
    default:
      return MONTH_SPECS;
  }
}

/** What the Spreadsheet is given: January as the records' sheet, the other months, the year and the net worth. */
export interface FamilyBudgetSheets {
  readonly records: readonly WorkbookRecord[];
  readonly columns: readonly SpreadsheetColumn<WorkbookRecord>[];
  readonly sheetName: string;
  readonly sheets: readonly SpreadsheetSheetInput[];
}

/** The household's workbook, as the Spreadsheet's props, its sheets in the workbook's order. */
export function familyBudgetSheets(): FamilyBudgetSheets {
  const all = workbookSheets(datasetWorkbook(familyBudgetDataset));
  const january = sheetOf(all, "m01");
  const others = all.filter((sheet): boolean => sheet.id !== january.id);
  return {
    records: january.records,
    columns: recordColumns(january, JANUARY_SPECS),
    sheetName: january.name,
    sheets: others.map((sheet): SpreadsheetSheetInput => sheetInput(sheet, specsOf(sheet))),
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
    currency: "MYR",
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
 * the year and the net-worth calculator.
 */
export function SpreadsheetScenario28Example(): React.JSX.Element {
  const [sheets] = React.useState(familyBudgetSheets);
  const kpis = React.useMemo(() => familyBudgetDataset.kpis(familyBudgetDataset.rows().toArray()), []);
  return (
    <div className="flex w-full min-w-0 flex-col gap-4">
      <ScenarioKpiBand kpis={kpis} label="Family budget key figures" previousLabel="vs target" />
      <p className="text-sm text-muted-foreground">
        Type a month&apos;s actual and the Year and NetWorth tabs follow. Actuals are typed to September; October to December show
        the plan as the forecast. The key figures are the saved budget&apos;s.
      </p>
      <Spreadsheet
        data={sheets.records}
        columns={sheets.columns}
        getRowId={workbookRecordId}
        sheetName={sheets.sheetName}
        sheets={sheets.sheets}
        features={FEATURES}
        locale={SAMPLE_LOCALE}
        height={520}
        aria-label="Family budget"
      />
    </div>
  );
}
