// Scenario 19, Category Forecast (PRESETS.md): each department's categories forecast month by month from last year's
// sales and a growth percentage, worked out by formulas across two sheets. "Forecast" holds the growth inputs, the
// twelve forecast months (`=ROUND(LastYear!B2*(1+$B2/100),2)`), the outlook, the plan and outlook against plan;
// "LastYear" holds last year's months. Change a growth and its line's months, outlook and the totals follow.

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
} from "@/features/showcase/examples/spreadsheet/spreadsheet-scenario-kit-19-28";
import {
  CATEGORY_GROWTH_RANGE,
  categoryForecastDataset,
  SAMPLE_CURRENCY,
  SAMPLE_LOCALE,
  SAMPLE_MONTHS,
} from "@/features/showcase/sample-data/data-grid";

/** Amounts in ringgit, as the records' sheet takes a format. */
const MONEY: WorkbookColumnSpec["format"] = { type: "currency", currency: SAMPLE_CURRENCY };
/** The same format as another sheet takes it: the one the dataset states for its amounts. */
const SHEET_MONEY = hintFormat(categoryForecastDataset.columns, "plan");

/**
 * The month columns (`CATEGORY_FORECAST_MONTHS` are the sample months' ids), headed by the month's short name, in
 * `format`.
 */
function monthSpecs<TFormat>(format: TFormat, readOnly: boolean): [string, ColumnSpecBase & { readonly format: TFormat }][] {
  return SAMPLE_MONTHS.map((month): [string, ColumnSpecBase & { readonly format: TFormat }] => [
    month.id,
    { header: month.label, format, width: 128, type: "number", readOnly },
  ]);
}

/** How the Forecast sheet's columns show; the worked-out ones take no input. */
const FORECAST_SPECS = new Map<string, WorkbookColumnSpec>([
  ["label", { header: "Department · category", width: 240, readOnly: true }],
  ["growth", { header: "Growth %", width: 96, type: "number", format: { type: "number", maximumFractionDigits: 0 } }],
  ...monthSpecs(MONEY, true),
  ["outlook", { header: "Outlook", format: MONEY, width: 152, readOnly: true, type: "number" }],
  ["plan", { header: "Plan", format: MONEY, width: 152, type: "number" }],
  ["vsPlan", { header: "Vs plan", width: 96, readOnly: true, format: { type: "percentage", maximumFractionDigits: 1 } }],
]);

/** How the LastYear sheet's columns show: the line, then every month an amount people may correct. */
const LAST_YEAR_SPECS = new Map<string, SheetColumnSpec>([
  ["label", { header: "Department · category", width: 240, readOnly: true }],
  ...monthSpecs(SHEET_MONEY, false),
]);

/** What the Spreadsheet is given: the Forecast sheet as records, LastYear as a second sheet. */
export interface CategoryForecastSheets {
  readonly records: readonly WorkbookRecord[];
  readonly columns: readonly SpreadsheetColumn<WorkbookRecord>[];
  readonly sheetName: string;
  readonly sheets: readonly SpreadsheetSheetInput[];
}

/** The forecasting workbook, as the Spreadsheet's props. */
export function categoryForecastSheets(): CategoryForecastSheets {
  const sheets = workbookSheets(datasetWorkbook(categoryForecastDataset));
  const forecast = sheetOf(sheets, "forecast");
  return {
    records: forecast.records,
    columns: recordColumns(forecast, FORECAST_SPECS),
    sheetName: forecast.name,
    sheets: [sheetInput(sheetOf(sheets, "last-year"), LAST_YEAR_SPECS)],
  };
}

/** A growth is a whole percentage in the slider's range; an amount is never negative. */
export function validateForecastCell(input: SpreadsheetValidationInput): SpreadsheetValidationResult {
  if (input.columnId === "growth") {
    const { min, max } = CATEGORY_GROWTH_RANGE;
    const growth = Number(input.value);
    const valid = Number.isInteger(growth) && growth >= min && growth <= max && input.text.trim() !== "";
    return valid ? { ok: true } : { ok: false, message: `Growth is a whole percentage from ${String(min)} to ${String(max)}.` };
  }
  return Number(input.value) < 0 ? { ok: false, message: "An amount cannot be negative." } : { ok: true };
}

/** Every Spreadsheet feature, the growth and amount rules, and outlook against plan in colour and weight. */
const FEATURES: readonly SpreadsheetFeature[] = [
  ...spreadsheetPreset().filter((feature): boolean => feature.id !== "formatting"),
  formatting({
    currency: "MYR",
    rules: [
      {
        id: "below-plan",
        columnId: "vsPlan",
        condition: { kind: "threshold", operator: "lt", value: 100 },
        style: { tone: "warning", weight: "strong" },
      },
      {
        id: "on-plan",
        columnId: "vsPlan",
        condition: { kind: "threshold", operator: "gte", value: 100 },
        style: { tone: "success" },
      },
    ],
  }),
  validation({ validator: { validate: validateForecastCell } }),
];

/**
 * The forecast: the key figures, then the Forecast sheet, whose growth column is the one input most people change.
 * The LastYear tab holds the history every month's formula reads.
 */
export function SpreadsheetScenario19Example(): React.JSX.Element {
  const [sheets] = React.useState(categoryForecastSheets);
  const kpis = React.useMemo(() => categoryForecastDataset.kpis(categoryForecastDataset.rows().toArray()), []);
  return (
    <div className="flex w-full min-w-0 flex-col gap-4">
      <ScenarioKpiBand kpis={kpis} label="Category forecast key figures" previousLabel="vs plan" />
      <p className="text-sm text-muted-foreground">
        Type a growth from {CATEGORY_GROWTH_RANGE.min}% to {CATEGORY_GROWTH_RANGE.max}%: the line&apos;s months, its outlook and
        the totals recalculate. The key figures are the saved plan&apos;s.
      </p>
      <Spreadsheet
        data={sheets.records}
        columns={sheets.columns}
        getRowId={workbookRecordId}
        sheetName={sheets.sheetName}
        sheets={sheets.sheets}
        features={FEATURES}
        locale={SAMPLE_LOCALE}
        height={480}
        aria-label="Category forecast"
      />
    </div>
  );
}
