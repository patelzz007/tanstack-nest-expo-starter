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

import type { ColumnFormatInput, ConditionalRuleInput, WorkbookColumn } from "@repo/ui-kit-logic";
import { Badge } from "@repo/ui/components/badge";
import {
  formatting,
  Spreadsheet,
  SPREADSHEET_DATA_SHEET_ID,
  validation,
  type SpreadsheetColumn,
  type SpreadsheetSheetInput,
  type SpreadsheetTransactionEvent,
  type SpreadsheetValidationInput,
  type SpreadsheetValidationResult,
} from "@repo/ui/components/spreadsheet";
import * as React from "react";

import {
  SAMPLE_CURRENCY,
  SAMPLE_LOCALE,
  STOCK_MIX_CATEGORIES,
  STOCK_MIX_SEASONS,
  stockMixDataset,
} from "@/features/showcase/sample-data/data-grid";

import {
  documentRecords,
  extraSheet,
  inputCellValidator,
  numberOf,
  presetWith,
  recordColumn,
  recordId,
  requireWorkbook,
  ScenarioSheetIntro,
  sheetColumn,
  sheetRecords,
  splitFirst,
  textOf,
  type SheetRecord,
} from "./spreadsheet-scenario-parts";

/** The rows that are worked out, not typed. */
const SUMMARY_ROWS: ReadonlySet<string> = new Set(["average", "gap"]);
const CATEGORIES: ReadonlySet<string> = new Set(STOCK_MIX_CATEGORIES);
/** What every share and Total adds up to. */
const WHOLE = 100;
/** How many stores off 100 % the line under the sheet names before it counts the rest. */
const NAMED_OFF = 3;

const SHARE_FORMAT: ColumnFormatInput = { type: "percentage", input: "percent", maximumFractionDigits: 2 };
const UNITS_FORMAT: ColumnFormatInput = { type: "number", maximumFractionDigits: 0 };

const WORKBOOK = requireWorkbook(stockMixDataset.workbook);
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

/** The first season's sheet, as the records. */
const RECORDS: readonly SheetRecord[] = sheetRecords(WORKBOOK, SEASONS.first.id);

/** The other seasons, as sheets after it. */
const EXTRA_SHEETS: readonly SpreadsheetSheetInput[] = SEASONS.rest.map((season): SpreadsheetSheetInput =>
  extraSheet(season.id, season.name, sheetRecords(WORKBOOK, season.id), SHEET_COLUMNS),
);

/** The store column's text of a row of the first season. */
export function labelOf(rowId: string): string {
  return textOf(RECORDS.find((record): boolean => record.id === rowId)?.cells.get("store")) ?? rowId;
}

/** The first season's rules: the target row in bold, the average and gap rows tinted, a Total off 100 % flagged. */
const RULES: readonly ConditionalRuleInput[] = [
  ...[...SUMMARY_ROWS].map((rowId): ConditionalRuleInput => ({
    id: `summary-${rowId}`,
    priority: 0,
    scope: "row",
    columnId: "store",
    condition: { kind: "text", operator: "equals", value: labelOf(rowId) },
    style: { tone: "info", surface: "soft" },
    // The average and gap rows never add up to exactly 100: no rule after this one flags them.
    stopIfTrue: true,
  })),
  {
    id: "target",
    priority: 1,
    scope: "row",
    columnId: "store",
    condition: { kind: "text", operator: "equals", value: labelOf("target") },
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

const FEATURES = presetWith(
  formatting({ currency: SAMPLE_CURRENCY, rules: RULES }),
  validation({
    validator: inputCellValidator({
      isInput: isShareCell,
      refusal: "Only the category shares of the target and the stores take a value; the rest is worked out.",
      check: checkShare,
    }),
  }),
);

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

/** Every season's rows as the workbook seeds them. */
function seededSeasons(): ReadonlyMap<string, readonly SheetRecord[]> {
  return new Map(
    STOCK_MIX_SEASONS.map((season): [string, readonly SheetRecord[]] => [season.id, sheetRecords(WORKBOOK, season.id)]),
  );
}

const PERCENT = new Intl.NumberFormat(SAMPLE_LOCALE, { maximumFractionDigits: 2 });

/** What the line under the sheet says about the rows off 100 %. */
export function offMixMessage(off: readonly OffMix[]): string {
  if (off.length === 0) {
    return "Every mix adds up to 100% in all four seasons.";
  }
  const named = off.slice(0, NAMED_OFF).map((mix): string => `${mix.season} · ${mix.store} (${PERCENT.format(mix.total)}%)`);
  const more = off.length > NAMED_OFF ? `, and ${String(off.length - NAMED_OFF)} more` : "";
  return `Not 100%: ${named.join(", ")}${more}.`;
}

/** Scenario 6, Stock Mix: a sheet per season of each store's category shares against the target mix. */
export function SpreadsheetScenario06Example(): React.JSX.Element {
  const [seasons, setSeasons] = React.useState(seededSeasons);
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
        data={RECORDS}
        columns={COLUMNS}
        getRowId={recordId}
        features={FEATURES}
        sheetName={SEASONS.first.name}
        sheets={EXTRA_SHEETS}
        onTransaction={onTransaction}
        locale={SAMPLE_LOCALE}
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
