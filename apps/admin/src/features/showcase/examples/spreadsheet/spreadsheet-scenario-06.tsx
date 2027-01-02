// Scenario 6, Stock Mix (#51, plan 11.3): the share of each category in each store's stock, one sheet per season.
// The store and capacity columns are pinned on the left and the Total on the right; the shares of the target and of
// each store are the inputs people type, paste and fill, and the Totals, the average mix and its gap to target are
// formulas. A share is a whole percentage from 0 to 100; a Total that is not 100 % is flagged in the sheet, and the
// line under it names every store off 100 % in any season.
//
// TODO(#51 engine): pinned columns on every sheet — the Raya, MidYear and YearEnd tabs scroll the store and Total
// away, because pins apply to the records' sheet only.
// TODO(#51 engine): conditional formatting on every sheet — a Total off 100 % is tinted on the CNY sheet only; the
// line under the sheet names the other seasons' stores.
// TODO(#51 engine): row rules in validation — "the shares add up to 100" needs the whole change (a pasted row), not
// one cell at a time, so it is flagged rather than refused.

import { SHOWCASE_CURRENCY, STOCK_MIX_CATEGORIES, STOCK_MIX_SEASONS, type ShowcaseWorkbook } from "@repo/contracts/showcase";
import type { ColumnFormatInput, ConditionalRuleInput, WorkbookColumn } from "@repo/ui-kit-logic";
import { Badge } from "@repo/ui/components/badge";
import {
  formatting,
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
import * as React from "react";

import { useShowcaseWorkbookCommands, useShowcaseWorkbookSheet } from "@/features/showcase/application/showcase-workbook-sheet";

import {
  documentRecords,
  extraSheet,
  inputCellValidator,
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
  splitFirst,
  textOf,
  type LoadedScenarioWorkbook,
  type SheetRecord,
} from "./spreadsheet-scenario-parts";

/** The dataset the sheet reads: its workbook has a sheet per season. */
const STOCK_MIX_DATASET = "stock-mix";

/** The rows that are worked out, not typed. */
const SUMMARY_ROWS: ReadonlySet<string> = new Set(["average", "gap"]);
const CATEGORIES: ReadonlySet<string> = new Set(STOCK_MIX_CATEGORIES);
/** What every share and Total adds up to. */
const WHOLE = 100;
/** How many stores off 100 % the line under the sheet names before it counts the rest. */
const NAMED_OFF = 3;

const SHARE_FORMAT: ColumnFormatInput = { type: "percentage", input: "percent", maximumFractionDigits: 2 };
const UNITS_FORMAT: ColumnFormatInput = { type: "number", maximumFractionDigits: 0 };

const SEASONS = splitFirst(STOCK_MIX_SEASONS);

/** A category's header: `apparel` is "Apparel". */
function headerOf(category: string): string {
  return `${category.charAt(0).toUpperCase()}${category.slice(1)}`;
}

/** The records' sheet's columns: store and capacity pinned at the start, the categories, the Total pinned at the end. */
const COLUMNS: readonly SpreadsheetColumn<SheetRecord>[] = [
  recordColumn("store", "Store", { type: "text", pin: "start", readOnly: true, width: 168 }),
  recordColumn("capacity", "Capacity", { pin: "start", readOnly: true, formulas: true, format: UNITS_FORMAT, width: 104 }),
  ...STOCK_MIX_CATEGORIES.map((category): SpreadsheetColumn<SheetRecord> =>
    recordColumn(category, headerOf(category), { formulas: true, format: SHARE_FORMAT, width: 104 }),
  ),
  recordColumn("total", "Total", { pin: "end", readOnly: true, formulas: true, format: SHARE_FORMAT, width: 96 }),
];

/** The same columns for the other seasons' sheets. */
const SHEET_COLUMNS: readonly WorkbookColumn[] = [
  sheetColumn("store", { label: "Store", readOnly: true }),
  sheetColumn("capacity", { label: "Capacity", readOnly: true, formulas: true, format: UNITS_FORMAT }),
  ...STOCK_MIX_CATEGORIES.map((category): WorkbookColumn =>
    sheetColumn(category, { label: headerOf(category), formulas: true, format: SHARE_FORMAT }),
  ),
  sheetColumn("total", { label: "Total", readOnly: true, formulas: true, format: SHARE_FORMAT }),
];

/** The store column's text of a row of the first season. */
export function labelOf(records: readonly SheetRecord[], rowId: string): string {
  return textOf(records.find((record): boolean => record.id === rowId)?.cells.get("store")) ?? rowId;
}

/** The first season's rules: the target row in bold, the average and gap rows tinted, a Total off 100 % flagged. */
function rulesOf(records: readonly SheetRecord[]): ConditionalRuleInput[] {
  return [
    ...[...SUMMARY_ROWS].map((rowId): ConditionalRuleInput => ({
      id: `summary-${rowId}`,
      priority: 0,
      scope: "row",
      columnId: "store",
      condition: { kind: "text", operator: "equals", value: labelOf(records, rowId) },
      style: { tone: "info", surface: "soft" },
      // The average and gap rows never add up to exactly 100: no rule after this one flags them.
      stopIfTrue: true,
    })),
    {
      id: "target",
      priority: 1,
      scope: "row",
      columnId: "store",
      condition: { kind: "text", operator: "equals", value: labelOf(records, "target") },
      style: { weight: "strong" },
    },
    {
      id: "total-off-100",
      priority: 2,
      columnId: "total",
      condition: { kind: "threshold", operator: "neq", value: WHOLE },
      style: { tone: "danger", surface: "soft", weight: "strong" },
    },
  ];
}

/** Whether a cell is a share people type: a category of the target or of a store. */
export function isShareCell(cell: Pick<SpreadsheetValidationInput, "rowId" | "columnId">): boolean {
  return CATEGORIES.has(cell.columnId) && !SUMMARY_ROWS.has(cell.rowId);
}

/** A share is a whole percentage from 0 to 100, or nothing (a cleared cell counts as 0). */
export function checkShare(cell: Pick<SpreadsheetValidationInput, "value">): SpreadsheetValidationResult {
  if (cell.value === null) {
    return { ok: true };
  }
  const share = numberOf(cell.value);
  return share !== null && Number.isInteger(share) && share >= 0 && share <= WHOLE
    ? { ok: true }
    : { ok: false, message: "A share is a whole percentage from 0 to 100." };
}

/** The sheet's features, with the first season's rules. */
function featuresOf(records: readonly SheetRecord[]): SpreadsheetFeature[] {
  return presetWith(
    formatting({ currency: SHOWCASE_CURRENCY, rules: rulesOf(records) }),
    validation({
      validator: inputCellValidator({
        isInput: isShareCell,
        refusal: "Only the category shares of the target and the stores take a value; the rest is worked out.",
        check: checkShare,
      }),
    }),
  );
}

/** A row of a season whose shares do not add up to 100. */
export interface OffMix {
  readonly season: string;
  readonly store: string;
  readonly total: number;
}

/** The rows of every season whose shares do not add up to 100, in season and row order. */
export function offMixes(seasons: ReadonlyMap<string, readonly SheetRecord[]>): OffMix[] {
  return STOCK_MIX_SEASONS.flatMap((season): OffMix[] =>
    (seasons.get(season.id) ?? [])
      .filter((record): boolean => !SUMMARY_ROWS.has(record.id))
      .map((record): OffMix => ({
        season: season.name,
        store: textOf(record.cells.get("store")) ?? record.id,
        total: STOCK_MIX_CATEGORIES.reduce((sum, category): number => sum + (numberOf(record.cells.get(category)) ?? 0), 0),
      }))
      .filter((mix): boolean => mix.total !== WHOLE),
  );
}

const PERCENT = new Intl.NumberFormat(SHEET_LOCALE, { maximumFractionDigits: 2 });

/** What the line under the sheet says about the rows off 100 %. */
export function offMixMessage(off: readonly OffMix[]): string {
  if (off.length === 0) {
    return "Every mix adds up to 100% in all four seasons.";
  }
  const named = off.slice(0, NAMED_OFF).map((mix): string => `${mix.season} · ${mix.store} (${PERCENT.format(mix.total)}%)`);
  const more = off.length > NAMED_OFF ? `, and ${String(off.length - NAMED_OFF)} more` : "";
  return `Not 100%: ${named.join(", ")}${more}.`;
}

/** The sheet as the workbook seeds it: the first season's records, the other seasons' sheets, and the features. */
export interface StockMixSheet {
  readonly records: readonly SheetRecord[];
  readonly extraSheets: readonly SpreadsheetSheetInput[];
  readonly features: SpreadsheetFeature[];
  /** Every season's rows, by season id. */
  readonly seasons: ReadonlyMap<string, readonly SheetRecord[]>;
}

/** The Spreadsheet's props from the dataset's workbook. */
export function stockMixSheet(workbook: ShowcaseWorkbook): StockMixSheet {
  const seasons = new Map(
    STOCK_MIX_SEASONS.map((season): [string, readonly SheetRecord[]] => [season.id, sheetRecords(workbook, season.id)]),
  );
  const records = sheetRecords(workbook, SEASONS.first.id);
  return {
    records,
    extraSheets: SEASONS.rest.map((season): SpreadsheetSheetInput =>
      extraSheet(season.id, season.name, sheetRecords(workbook, season.id), SHEET_COLUMNS),
    ),
    features: featuresOf(records),
    seasons,
  };
}

/**
 * Scenario 6, Stock Mix: a sheet per season of each store's category shares against the target mix. The first
 * season's rows come from the API's workbook, in its order (its formulas name cells by position), and every share
 * typed there is saved to it; the other seasons' tabs come from the dataset's description.
 */
export function SpreadsheetScenario06Example(): React.JSX.Element {
  return (
    <ScenarioWorkbookGate datasetId={STOCK_MIX_DATASET} label="stock mix">
      {(scenario: LoadedScenarioWorkbook): React.JSX.Element => <Scenario06Sheet scenario={scenario} />}
    </ScenarioWorkbookGate>
  );
}

/** The scenario's sheet, over its dataset's workbook. */
function Scenario06Sheet({ scenario }: { readonly scenario: LoadedScenarioWorkbook }): React.JSX.Element {
  const { workbook } = scenario;
  const sheet = React.useMemo((): StockMixSheet => stockMixSheet(workbook), [workbook]);
  return <StockMixView sheet={sheet} />;
}

/** The sheet and the line under it, which names every store off 100 %. */
function StockMixView({ sheet }: { readonly sheet: StockMixSheet }): React.JSX.Element {
  const [seasons, setSeasons] = React.useState(sheet.seasons);
  const source = useShowcaseWorkbookSheet(STOCK_MIX_DATASET, SEASONS.first.id, SHEET_RECORDS);
  const saves = useShowcaseWorkbookCommands(STOCK_MIX_DATASET, SEASONS.first.id);
  const onTransaction = React.useCallback((event: SpreadsheetTransactionEvent): void => {
    const seasonId = event.sheetId === SPREADSHEET_DATA_SHEET_ID ? SEASONS.first.id : event.sheetId;
    setSeasons((current) => new Map(current).set(seasonId, documentRecords(event.document)));
  }, []);
  const off = offMixes(seasons);

  return (
    <div className="flex min-w-0 flex-col gap-3">
      <ScenarioSheetIntro
        tryThis="Move stock between categories: lower one share and the Total turns red; raise another by the same and it is back at 100%. Paste a row of shares, fill one down with Ctrl+D (Cmd+D on a Mac), undo with Ctrl+Z, and switch seasons with the tabs under the sheet."
        inputs="the category shares of the target row and of every store, as whole percentages from 0 to 100. Capacity, the Totals and the average and gap rows are worked out."
      />
      <Spreadsheet<SheetRecord>
        source={source}
        commandPort={saves}
        columns={COLUMNS}
        getRowId={recordId}
        features={sheet.features}
        sheetName={SEASONS.first.name}
        sheets={sheet.extraSheets}
        onTransaction={onTransaction}
        locale={SHEET_LOCALE}
        height={400}
        aria-label="Stock mix by store"
      />
      <p aria-live="polite" className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
        <Badge variant={off.length === 0 ? "success-light" : "destructive-light"}>
          {off.length === 0 ? "All at 100%" : `${String(off.length)} off 100%`}
        </Badge>
        <span data-testid="stock-mix-status">{offMixMessage(off)}</span>
      </p>
    </div>
  );
}
