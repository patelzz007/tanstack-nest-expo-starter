// Scenario 7, Fourplex Pro Forma (#51, plan 11.3): a four-unit rental's income, expenses and returns over 5 to 20
// years. The Assumptions sheet holds the inputs behind the named ranges (Units, Rent, RentGrowth, Vacancy,
// ExpenseGrowth, Equity, DebtService); the Pro Forma sheet works out every year from them, across the sheets, with its
// line labels pinned. Only the assumptions and year 1 of the input lines take a value. The horizon picker remounts the
// sheet with 5, 10, 15 or 20 year columns and keeps what was typed.
//
// TODO(#51 engine): columns that change without a remount — the horizon picker gives the Spreadsheet a new `key`, so
// the Pro Forma reads its saved cells from the API again, the example carries the Assumptions tab's edits over, and
// undo starts afresh.
// TODO(#51 engine): cell formats and styles the consumer seeds — the blue input cells, and money as MYR beside ROI as
// a percentage in one year column (a column has one format, so the sheet writes plain numbers, in RM and percent).
// TODO(#51 engine): pinned rows — the Total ROI line as a footer that stays in view.
// TODO(#51 engine): row groups — fold the Income, Expenses and Returns sections.

import {
  FOURPLEX_HORIZONS,
  FOURPLEX_YEARS,
  FourplexLineSchema,
  SHOWCASE_CURRENCY,
  type FourplexLine,
  type ShowcaseWorkbook,
} from "@repo/contracts/showcase";
import type { ColumnFormatInput, ConditionalRuleInput, WorkbookColumn } from "@repo/ui-kit-logic";
import {
  formatting,
  formulas,
  Spreadsheet,
  SPREADSHEET_DATA_SHEET_ID,
  validation,
  type SpreadsheetColumn,
  type SpreadsheetFeature,
  type SpreadsheetSheetInput,
  type SpreadsheetTransactionEvent,
  type SpreadsheetValidationInput,
  type SpreadsheetValidationResult,
} from "@repo/ui/components/spreadsheet";
import { ToggleGroup, ToggleGroupItem } from "@repo/ui/components/toggle-group";
import * as React from "react";

import { useShowcaseSheetRows } from "@/features/showcase/application/showcase-sheet-rows";
import { useShowcaseWorkbookCommands, useShowcaseWorkbookSheet } from "@/features/showcase/application/showcase-workbook-sheet";

import {
  documentRecords,
  extraSheet,
  inputCellValidator,
  mergeRecords,
  numberOf,
  presetWith,
  recordColumn,
  recordId,
  ScenarioSheetIntro,
  ScenarioWorkbookGate,
  SHEET_LOCALE,
  SHEET_RECORDS,
  sheetColumn,
  sheetRecords,
  workbookSheet,
  type LoadedScenarioWorkbook,
  type SheetRecord,
} from "./spreadsheet-scenario-parts";

/** The dataset the sheet reads: its lines, and a workbook of an assumptions sheet and the pro forma. */
const FOURPLEX_DATASET = "fourplex-pro-forma";
const ASSUMPTIONS_SHEET = "assumptions";
const PRO_FORMA_SHEET = "pro-forma";
/** The horizon the sheet opens with, in years. */
export const DEFAULT_HORIZON = 10;

/** The lines whose year 1 is typed. */
export function inputLinesOf(lines: readonly FourplexLine[]): ReadonlySet<string> {
  return new Set(lines.filter((line): boolean => line.kind === "input").map((line): string => line.id));
}
/** The assumptions that are ratios (0.03 is 3 %). */
const RATIOS: ReadonlySet<string> = new Set(["rentGrowth", "vacancy", "expenseGrowth"]);

/** What each assumption is measured in, for the sheet's third column. */
const UNITS: ReadonlyMap<string, string> = new Map([
  ["units", "homes in the building"],
  ["rent", "RM a month, per unit"],
  ["rentGrowth", "a year, as a ratio (0.03 is 3%)"],
  ["vacancy", "of gross rent, as a ratio"],
  ["expenseGrowth", "a year, as a ratio"],
  ["equity", "RM, invested once"],
  ["debtService", "RM a year"],
]);

const AMOUNT_FORMAT: ColumnFormatInput = { type: "number", minimumFractionDigits: 2, maximumFractionDigits: 2 };
const ASSUMPTION_FORMAT: ColumnFormatInput = { type: "number", maximumFractionDigits: 4 };

/** A year column's header: `y3` is "Year 3". */
function yearHeader(year: string): string {
  return `Year ${year.slice(1)}`;
}

/** The Pro Forma's columns for a horizon: the pinned line labels, then that many years. */
export function proFormaColumns(horizon: number): SpreadsheetColumn<SheetRecord>[] {
  return [
    recordColumn("label", "Line", { type: "text", pin: "start", readOnly: true, width: 208 }),
    ...FOURPLEX_YEARS.slice(0, horizon).map((year): SpreadsheetColumn<SheetRecord> =>
      recordColumn(year, yearHeader(year), { formulas: true, format: AMOUNT_FORMAT, width: 116 }),
    ),
  ];
}

const ASSUMPTION_COLUMNS: readonly WorkbookColumn[] = [
  sheetColumn("label", { label: "Assumption", readOnly: true }),
  sheetColumn("value", { label: "Value", format: ASSUMPTION_FORMAT }),
  sheetColumn("unit", { label: "Measured in", readOnly: true }),
];

/** What an assumption is measured in; nothing for one the list does not know. */
export function unitOf(assumptionId: string): string {
  return UNITS.get(assumptionId) ?? "";
}

/** The assumptions as the workbook seeds them, with what each is measured in. */
function seededAssumptions(workbook: ShowcaseWorkbook): SheetRecord[] {
  return sheetRecords(workbook, ASSUMPTIONS_SHEET).map((record): SheetRecord => ({
    id: record.id,
    cells: new Map([...record.cells, ["unit", unitOf(record.id)]]),
  }));
}

/** The Pro Forma's rules: section headings and subtotals in bold, the input lines' labels blue, ROI tinted. */
function rulesOf(lines: readonly FourplexLine[]): ConditionalRuleInput[] {
  return lines.flatMap((line): ConditionalRuleInput[] => {
    const condition = {
      kind: "text",
      operator: "equals",
      value: line.label,
      caseSensitive: true,
    } satisfies ConditionalRuleInput["condition"];
    switch (line.kind) {
      case "section":
      case "subtotal":
        return [{ id: `bold-${line.id}`, scope: "row", columnId: "label", condition, style: { weight: "strong" } }];
      case "total":
        return [
          {
            id: `total-${line.id}`,
            scope: "row",
            columnId: "label",
            condition,
            style: { tone: "info", surface: "soft", weight: "strong" },
          },
        ];
      case "input":
        return [{ id: `input-${line.id}`, columnId: "label", condition, style: { tone: "info" } }];
      default:
        return [];
    }
  });
}

/** Whether a cell takes a value: an assumption, or year 1 of an input line. */
export function isFourplexInput(
  inputLines: ReadonlySet<string>,
  cell: Pick<SpreadsheetValidationInput, "sheetId" | "rowId" | "columnId">,
): boolean {
  if (cell.sheetId === ASSUMPTIONS_SHEET) {
    return cell.columnId === "value";
  }
  return cell.sheetId === SPREADSHEET_DATA_SHEET_ID && cell.columnId === "y1" && inputLines.has(cell.rowId);
}

/** An input is a number of 0 or more; a ratio is at most 1, and the units a whole number of at least 1. */
export function checkFourplexInput(
  cell: Pick<SpreadsheetValidationInput, "sheetId" | "rowId" | "value">,
): SpreadsheetValidationResult {
  const amount = numberOf(cell.value);
  if (amount === null || amount < 0) {
    return { ok: false, message: "Type a number of 0 or more." };
  }
  if (cell.sheetId !== ASSUMPTIONS_SHEET) {
    return { ok: true };
  }
  if (RATIOS.has(cell.rowId) && amount > 1) {
    return { ok: false, message: "A rate is a ratio from 0 to 1: type 0.03 for 3%." };
  }
  if (cell.rowId === "units" && (!Number.isInteger(amount) || amount < 1)) {
    return { ok: false, message: "Units is a whole number of homes, 1 or more." };
  }
  return { ok: true };
}

/** The sheet's features: the lines' rules, the workbook's named ranges, and the input check. */
function featuresOf(workbook: ShowcaseWorkbook, lines: readonly FourplexLine[]): SpreadsheetFeature[] {
  const inputLines = inputLinesOf(lines);
  return presetWith(
    formatting({ currency: SHOWCASE_CURRENCY, rules: rulesOf(lines) }),
    formulas({ names: workbook.names }),
    validation({
      validator: inputCellValidator({
        isInput: (cell): boolean => isFourplexInput(inputLines, cell),
        refusal: "Only the assumptions and year 1 of the blue lines take a value; the rest is worked out.",
        check: checkFourplexInput,
      }),
    }),
  );
}

/** What the sheet shows: the horizon, and the Assumptions tab's records with every edit so far. */
interface FourplexView {
  readonly horizon: number;
  readonly assumptions: readonly SheetRecord[];
}

/** The sheet as the dataset seeds it: the view it opens with, and its features. */
export interface FourplexSheet {
  readonly view: FourplexView;
  readonly features: readonly SpreadsheetFeature[];
}

/** The Spreadsheet's props from the dataset's workbook and lines; the Pro Forma's rows are read from the API. */
export function fourplexSheet(workbook: ShowcaseWorkbook, lines: readonly FourplexLine[]): FourplexSheet {
  return {
    view: { horizon: DEFAULT_HORIZON, assumptions: seededAssumptions(workbook) },
    features: featuresOf(workbook, lines),
  };
}

/** A picked horizon, or `null` for none (a press on the pressed one) or one the picker does not offer. */
export function horizonOf(values: readonly string[]): number | null {
  const picked = Number(values.at(0));
  return FOURPLEX_HORIZONS.includes(picked) ? picked : null;
}

/**
 * Scenario 7, Fourplex Pro Forma: assumptions and a pro forma worked out from them, over a chosen horizon. The Pro
 * Forma's rows come from the API's workbook, in its order (the formulas name cells by position, so it offers no
 * sort), and every year-1 input typed is saved there; the Assumptions tab and the lines' styles come from the
 * dataset's description, read once.
 */
export function SpreadsheetScenario07Example(): React.JSX.Element {
  return (
    <ScenarioWorkbookGate datasetId={FOURPLEX_DATASET} label="fourplex pro forma">
      {(scenario: LoadedScenarioWorkbook): React.JSX.Element => <Scenario07Sheet scenario={scenario} />}
    </ScenarioWorkbookGate>
  );
}

/** The scenario's sheet, over its dataset's workbook. */
function Scenario07Sheet({ scenario }: { readonly scenario: LoadedScenarioWorkbook }): React.JSX.Element {
  const { workbook } = scenario;
  const lines = useShowcaseSheetRows(
    FOURPLEX_DATASET,
    FourplexLineSchema,
    workbookSheet(workbook, PRO_FORMA_SHEET).rowIds.length,
  );
  const sheet = React.useMemo((): FourplexSheet => fourplexSheet(workbook, lines), [workbook, lines]);
  return <FourplexSheetView sheet={sheet} />;
}

/**
 * The horizon picker and the sheet, which remounts when the horizon changes: the Pro Forma reads its saved cells from
 * the API again, and the Assumptions tab keeps what was typed in it.
 */
function FourplexSheetView({ sheet }: { readonly sheet: FourplexSheet }): React.JSX.Element {
  const [view, setView] = React.useState(sheet.view);
  const source = useShowcaseWorkbookSheet(FOURPLEX_DATASET, PRO_FORMA_SHEET, SHEET_RECORDS);
  const saves = useShowcaseWorkbookCommands(FOURPLEX_DATASET, PRO_FORMA_SHEET);
  // The Assumptions tab's records after its latest change, kept for the next remount; read only in the horizon's handler.
  const latest = React.useRef<readonly SheetRecord[]>([]);
  const onTransaction = React.useCallback((event: SpreadsheetTransactionEvent): void => {
    if (event.sheetId === ASSUMPTIONS_SHEET) latest.current = documentRecords(event.document);
  }, []);
  const onHorizonChange = (values: string[]): void => {
    const horizon = horizonOf(values);
    if (horizon === null) {
      return;
    }
    setView({ horizon, assumptions: mergeRecords(view.assumptions, latest.current) });
    latest.current = [];
  };
  const columns = React.useMemo(() => proFormaColumns(view.horizon), [view.horizon]);
  const sheets = React.useMemo(
    (): readonly SpreadsheetSheetInput[] => [extraSheet(ASSUMPTIONS_SHEET, "Assumptions", view.assumptions, ASSUMPTION_COLUMNS)],
    [view.assumptions],
  );

  return (
    <div className="flex min-w-0 flex-col gap-3">
      <ScenarioSheetIntro
        tryThis="On the Assumptions tab, raise the rent or the vacancy and every year of the Pro Forma follows, through the named ranges its formulas use. Change a year-1 expense, undo with Ctrl+Z (Cmd+Z on a Mac), or pick a horizon: what you typed stays."
        inputs="every value on the Assumptions tab, and year 1 of the blue lines (parking and laundry, and the five expenses). Later years grow by formula. Amounts are in RM; Total ROI is in percent."
      >
        <ToggleGroup
          aria-label="Horizon in years"
          variant="outline"
          size="sm"
          spacing={0}
          value={[String(view.horizon)]}
          onValueChange={onHorizonChange}
        >
          {FOURPLEX_HORIZONS.map((horizon) => (
            <ToggleGroupItem key={horizon} value={String(horizon)} aria-label={`${String(horizon)} years`}>
              {`${String(horizon)} yr`}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </ScenarioSheetIntro>
      <Spreadsheet<SheetRecord>
        key={view.horizon}
        source={source}
        commandPort={saves}
        columns={columns}
        getRowId={recordId}
        features={sheet.features}
        sheetName="Pro Forma"
        sheets={sheets}
        onTransaction={onTransaction}
        locale={SHEET_LOCALE}
        height={420}
        aria-label="Fourplex pro forma"
      />
    </div>
  );
}
