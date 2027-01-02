// Scenario 15, Retail P&L Outlook (#51, plan 11.3): 18 lines over the twelve months of 2026, the full year, the budget
// and the variance. January to September are actuals; October to December are the forecast, typed or pasted into the
// input lines, with a confidence per line. Subtotals, margins and their rates, the full year and the variance are
// formulas; a variance past the tolerance (5 % of budget) is flagged, and the line labels stay pinned.
//
// TODO(#51 engine): row groups — section headings (Revenue, Cost of sales, Gross margin, Operating expenses, Profit)
// and folding; a heading row cannot be added without moving every formula's address.
// TODO(#51 engine): cell formats the consumer seeds — money as MYR beside the rates as percentages in one month
// column (a column has one format, so the sheet writes plain numbers, in RM and percent).
// TODO(#51 engine): read-only cells — the actuals and worked-out lines are refused by the validator, but only a whole
// column can be marked read-only for assistive technology.

import type { ShowcaseRow } from "@repo/contracts";
import {
  RETAIL_PNL_FORECAST_MONTHS,
  RETAIL_PNL_TOLERANCE_PERCENT,
  RetailPnlLineSchema,
  SHOWCASE_CURRENCY,
  SHOWCASE_MONTHS,
  type RetailPnlLine,
} from "@repo/contracts/showcase";
import type { CellStyleToken, ColumnFormatInput, ConditionalRuleInput, PercentageReference } from "@repo/ui-kit-logic";
import {
  formatting,
  Spreadsheet,
  validation,
  type SpreadsheetColumn,
  type SpreadsheetFeature,
  type SpreadsheetValidationInput,
  type SpreadsheetValidationResult,
} from "@repo/ui/components/spreadsheet";
import * as React from "react";

import { useShowcaseSheetRows } from "@/features/showcase/application/showcase-sheet-rows";
import { useShowcaseWorkbookCommands, useShowcaseWorkbookSheet } from "@/features/showcase/application/showcase-workbook-sheet";

import {
  inputCellValidator,
  numberOf,
  presetWith,
  recordColumn,
  recordId,
  ScenarioSheetIntro,
  ScenarioWorkbookGate,
  SHEET_LOCALE,
  sheetRecordOf,
  textOf,
  workbookSheet,
  type LoadedScenarioWorkbook,
  type SheetRowReader,
  type SheetRecord,
} from "./spreadsheet-scenario-parts";

/** The dataset the sheet reads: its lines (with each input line's confidence) and the outlook workbook. */
const OUTLOOK_DATASET = "retail-pnl-outlook";
const OUTLOOK_SHEET = "outlook";
/** The levels a forecast's confidence takes. */
export const CONFIDENCE_LEVELS: readonly string[] = ["High", "Medium", "Low"];

/** The lines whose forecast is typed. */
export function inputLinesOf(lines: readonly RetailPnlLine[]): ReadonlySet<string> {
  return new Set(lines.filter((line): boolean => line.kind === "input").map((line): string => line.id));
}
const FORECAST: ReadonlySet<string> = new Set(RETAIL_PNL_FORECAST_MONTHS);
/** Far beyond any amount, so a range of it holds every number: how a whole column is tinted. */
const ANY_AMOUNT = 1e15;

const AMOUNT_FORMAT: ColumnFormatInput = { type: "number", maximumFractionDigits: 1 };

/** The column that is a field of the dataset's lines, saved to them: each line's confidence. */
const LINE_FIELDS: ReadonlySet<string> = new Set(["confidence"]);

/** Reads an Outlook sheet row the API serves as a record, with its line's confidence after the workbook's columns. */
export function outlookRecords(lines: readonly RetailPnlLine[]): SheetRowReader<SheetRecord> {
  const confidence = new Map(lines.map((line): [string, string | null] => [line.id, line.confidence]));
  return {
    parse: (row: ShowcaseRow): SheetRecord => {
      const record = sheetRecordOf(row);
      return { id: record.id, cells: new Map([...record.cells, ["confidence", confidence.get(record.id) ?? null]]) };
    },
  };
}

/** The columns, in the workbook's order (so its formulas' addresses hold), then the confidence. */
const COLUMNS: readonly SpreadsheetColumn<SheetRecord>[] = [
  recordColumn("label", "Line", { type: "text", pin: "start", readOnly: true, width: 208 }),
  ...SHOWCASE_MONTHS.map((month): SpreadsheetColumn<SheetRecord> =>
    recordColumn(month.id, FORECAST.has(month.id) ? `${month.label} (F)` : month.label, {
      formulas: true,
      format: AMOUNT_FORMAT,
      width: 112,
    }),
  ),
  recordColumn("fullYear", "Full year", { readOnly: true, formulas: true, format: AMOUNT_FORMAT, width: 124 }),
  recordColumn("budget", "Budget", { readOnly: true, formulas: true, format: AMOUNT_FORMAT, width: 124 }),
  recordColumn("variance", "Variance", { readOnly: true, formulas: true, format: AMOUNT_FORMAT, width: 112 }),
  recordColumn("confidence", "Confidence", { type: "text", width: 112 }),
];

/** A variance is a share of the line's budget. */
const BUDGET: PercentageReference = { kind: "column", columnId: "budget" };
/** How a variance past the tolerance shows. */
const PAST_TOLERANCE: CellStyleToken = { tone: "warning", surface: "soft", weight: "strong" };

/** Bold for subtotals and margins, muted rates, the forecast months tinted, a variance past the tolerance flagged. */
function rulesOf(lines: readonly RetailPnlLine[]): ConditionalRuleInput[] {
  return [
    ...RETAIL_PNL_FORECAST_MONTHS.map((month): ConditionalRuleInput => ({
      id: `forecast-${month}`,
      columnId: month,
      condition: { kind: "range", min: -ANY_AMOUNT, max: ANY_AMOUNT },
      style: { tone: "info", surface: "soft" },
    })),
    {
      id: "variance-over",
      columnId: "variance",
      condition: { kind: "percentage", operator: "gt", percent: RETAIL_PNL_TOLERANCE_PERCENT, of: BUDGET },
      style: PAST_TOLERANCE,
    },
    {
      id: "variance-under",
      columnId: "variance",
      condition: { kind: "percentage", operator: "lt", percent: -RETAIL_PNL_TOLERANCE_PERCENT, of: BUDGET },
      style: PAST_TOLERANCE,
    },
    ...lines
      .filter((line): boolean => line.kind !== "input")
      .map((line): ConditionalRuleInput => ({
        id: `line-${line.id}`,
        scope: "row",
        columnId: "label",
        condition: { kind: "text", operator: "equals", value: line.label, caseSensitive: true },
        style: line.kind === "rate" ? { tone: "muted" } : { weight: "strong" },
      })),
  ];
}

/** Whether a cell takes a value: a forecast month or the confidence of an input line. */
export function isOutlookInput(
  inputLines: ReadonlySet<string>,
  cell: Pick<SpreadsheetValidationInput, "rowId" | "columnId">,
): boolean {
  return inputLines.has(cell.rowId) && (FORECAST.has(cell.columnId) || cell.columnId === "confidence");
}

/** A forecast is an amount of 0 or more; a confidence is High, Medium, Low or nothing. */
export function checkOutlookInput(cell: Pick<SpreadsheetValidationInput, "columnId" | "value">): SpreadsheetValidationResult {
  if (cell.columnId === "confidence") {
    return cell.value === null || CONFIDENCE_LEVELS.includes(textOf(cell.value) ?? "")
      ? { ok: true }
      : { ok: false, message: "Confidence is High, Medium or Low." };
  }
  const amount = numberOf(cell.value);
  return amount !== null && amount >= 0 ? { ok: true } : { ok: false, message: "A forecast is an amount in RM of 0 or more." };
}

/** The sheet's features: the lines' rules and the input check. */
function featuresOf(lines: readonly RetailPnlLine[]): SpreadsheetFeature[] {
  const inputLines = inputLinesOf(lines);
  return presetWith(
    formatting({ currency: SHOWCASE_CURRENCY, rules: rulesOf(lines) }),
    validation({
      validator: inputCellValidator({
        isInput: (cell): boolean => isOutlookInput(inputLines, cell),
        refusal: "Only October to December of the input lines, and their confidence, take a value; actuals are closed.",
        check: checkOutlookInput,
      }),
    }),
  );
}

/**
 * Scenario 15, Retail P&L Outlook: the year's actuals and forecast against budget, with the variance flagged. The
 * workbook and the lines come from the dataset, read once: the formulas name cells by position, so the sheet keeps
 * the workbook's row order and offers no sort.
 */
export function SpreadsheetScenario15Example(): React.JSX.Element {
  return (
    <ScenarioWorkbookGate datasetId={OUTLOOK_DATASET} label="retail P&L outlook">
      {(scenario: LoadedScenarioWorkbook): React.JSX.Element => <Scenario15Sheet scenario={scenario} />}
    </ScenarioWorkbookGate>
  );
}

/** The scenario's sheet, over its dataset's workbook. */
function Scenario15Sheet({ scenario }: { readonly scenario: LoadedScenarioWorkbook }): React.JSX.Element {
  const { workbook } = scenario;
  const lines = useShowcaseSheetRows(OUTLOOK_DATASET, RetailPnlLineSchema, workbookSheet(workbook, OUTLOOK_SHEET).rowIds.length);
  const records = React.useMemo((): SheetRowReader<SheetRecord> => outlookRecords(lines), [lines]);
  const source = useShowcaseWorkbookSheet(OUTLOOK_DATASET, OUTLOOK_SHEET, records);
  const saves = useShowcaseWorkbookCommands(OUTLOOK_DATASET, OUTLOOK_SHEET, LINE_FIELDS);
  const features = React.useMemo((): SpreadsheetFeature[] => featuresOf(lines), [lines]);
  return (
    <div className="flex min-w-0 flex-col gap-3">
      <ScenarioSheetIntro
        tryThis={`Type or paste a forecast into October to December of an input line (copy three cells from another line, or from Excel) and the subtotals, the full year and the variance follow; a variance past ${String(RETAIL_PNL_TOLERANCE_PERCENT)}% of budget turns amber. Undo with Ctrl+Z (Cmd+Z on a Mac).`}
        inputs="the tinted October to December (F) cells of the input lines, and their Confidence (High, Medium or Low). January to September are actuals; subtotals, margins, the full year and the variance are worked out. Amounts are in RM; rates are in percent."
      />
      <Spreadsheet<SheetRecord>
        source={source}
        commandPort={saves}
        columns={COLUMNS}
        getRowId={recordId}
        features={features}
        sheetName="Outlook"
        locale={SHEET_LOCALE}
        height={420}
        aria-label="Retail P&L outlook"
      />
    </div>
  );
}
