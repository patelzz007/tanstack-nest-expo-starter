// Scenario 19, Category Forecast (PRESETS.md): each department's categories forecast month by month from last year's
// sales and a growth percentage, worked out by formulas across two sheets. "Forecast" holds the growth inputs, the
// twelve forecast months (`=ROUND(LastYear!B2*(1+$B2/100),2)`), the outlook, the plan and outlook against plan;
// "LastYear" holds last year's months. Change a growth and its line's months, outlook and the totals follow.

import { CATEGORY_GROWTH_RANGE, SHOWCASE_CURRENCY, SHOWCASE_MONTHS, type ShowcaseWorkbook } from "@repo/contracts/showcase";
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
  ScenarioWorkbookGate,
  SHEET_LOCALE,
  type LoadedScenarioWorkbook,
} from "@/features/showcase/examples/spreadsheet/spreadsheet-scenario-parts";
import type { ShowcaseColumnHint } from "@/features/showcase/utils/showcase-presentation";

/** The dataset the sheet reads: its workbook, key figures and column hints. */
const CATEGORY_FORECAST_DATASET = "category-forecast";

/** Amounts in ringgit, as the records' sheet takes a format. */
const MONEY: WorkbookColumnSpec["format"] = { type: "currency", currency: SHOWCASE_CURRENCY };

/**
 * The month columns (`CATEGORY_FORECAST_MONTHS` are the showcase months' ids), headed by the month's short name, in
 * `format`.
 */
function monthSpecs<TFormat>(format: TFormat, readOnly: boolean): [string, ColumnSpecBase & { readonly format: TFormat }][] {
  return SHOWCASE_MONTHS.map((month): [string, ColumnSpecBase & { readonly format: TFormat }] => [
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

/**
 * How the LastYear sheet's columns show: the line, then every month an amount people may correct, in the format the
 * dataset states for its amounts.
 */
function lastYearSpecs(hints: readonly ShowcaseColumnHint[]): Map<string, SheetColumnSpec> {
  return new Map<string, SheetColumnSpec>([
    ["label", { header: "Department · category", width: 240, readOnly: true }],
    ...monthSpecs(hintFormat(hints, "plan"), false),
  ]);
}

/** What the Spreadsheet is given: the Forecast sheet as records, LastYear as a second sheet. */
export interface CategoryForecastSheets {
  readonly records: readonly WorkbookRecord[];
  readonly columns: readonly SpreadsheetColumn<WorkbookRecord>[];
  readonly sheetName: string;
  readonly sheets: readonly SpreadsheetSheetInput[];
}

/** The forecasting workbook, as the Spreadsheet's props. */
export function categoryForecastSheets(workbook: ShowcaseWorkbook, hints: readonly ShowcaseColumnHint[]): CategoryForecastSheets {
  const sheets = workbookSheets(workbook);
  const forecast = sheetOf(sheets, "forecast");
  return {
    records: forecast.records,
    columns: recordColumns(forecast, FORECAST_SPECS),
    sheetName: forecast.name,
    sheets: [sheetInput(sheetOf(sheets, "last-year"), lastYearSpecs(hints))],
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
    currency: SHOWCASE_CURRENCY,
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
 * The LastYear tab holds the history every month's formula reads. The workbook and the key figures come from the
 * dataset's description; the formulas name cells by position, so the sheet keeps the workbook's row order.
 */
export function SpreadsheetScenario19Example(): React.JSX.Element {
  return (
    <ScenarioWorkbookGate datasetId={CATEGORY_FORECAST_DATASET} label="category forecast">
      {(scenario: LoadedScenarioWorkbook): React.JSX.Element => <Scenario19Sheet scenario={scenario} />}
    </ScenarioWorkbookGate>
  );
}

/** The scenario's sheet, over its dataset's workbook. */
function Scenario19Sheet({ scenario }: { readonly scenario: LoadedScenarioWorkbook }): React.JSX.Element {
  const { workbook, kpis, hints } = scenario;
  const sheets = React.useMemo((): CategoryForecastSheets => categoryForecastSheets(workbook, hints), [workbook, hints]);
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
        locale={SHEET_LOCALE}
        height={480}
        aria-label="Category forecast"
      />
    </div>
  );
}
