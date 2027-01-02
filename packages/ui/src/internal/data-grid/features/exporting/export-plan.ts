// What an export from a grid can cover, and the command a person's choices make (spec §5.10, answer 38). The rows are
// the page on screen, the selected rows, or every row the query matches; "every matching row" goes through the
// consumer's server export, because the grid never fetches everything itself. Selecting everything that matches makes
// "selected rows" a server export too, less the rows the person left out. Pure: the dialog only shows these choices.

import type { GridQuery } from "@repo/contracts";
import type {
  ColumnScope,
  ExportColumnDefinition,
  ExportCommandInput,
  ExportContent,
  ExportFile,
  ExportFormat,
  GridRowSelection,
  ExportTotalsInput,
  PivotExportMatrix,
  ServerExportRequest,
} from "@repo/ui-kit-logic";

/** The consumer's server export, answering with a finished file (answer 38). Its API applies the query and permissions. */
export type DataTableServerExport = (request: ServerExportRequest<GridQuery>) => Promise<{
  readonly kind: "file";
  readonly file: ExportFile;
}>;

/** Everything an export reads from the grid. A feature fills it from the table; a test or an app may give its own. */
export interface DataTableExportSource<TRow> {
  /** The file's title and the start of its name. */
  readonly title: string;
  /** The columns the person may see, each with whether it is shown. Nothing else is ever exported (spec do 23). */
  readonly columns: readonly ExportColumnDefinition<TRow>[];
  readonly rowId: (row: TRow) => string;
  /** The rows on screen, in their order. */
  readonly currentPage: readonly TRow[];
  /** Every row the grid holds, where the selected ones are looked for. */
  readonly loadedRows: readonly TRow[];
  /** The rows the person selected, or `null` when the grid cannot select. */
  readonly selection: GridRowSelection | null;
  /** How many rows the query matches; `null` when the server does not count. */
  readonly matchingCount: number | null;
  /** The query the grid shows, which the server export applies. */
  readonly query: GridQuery;
  /** The viewer's IANA time zone, which dates are written in where a format has none. */
  readonly timeZone: string;
  /** The pivot on screen, when the grid shows one: "this page" then exports the cross-tab, not the records. */
  readonly pivot?: PivotExportMatrix;
  /**
   * How deep a row of the page sits in a tree of records (a sub-row under its parent); when given, the page is
   * exported as an outline. Every row sits at the top when left out.
   */
  readonly depthOf?: (row: TRow) => number;
  /**
   * What "this page" writes when the grid draws more than its rows, such as a grouped view's group headers, their
   * aggregates and the records of the open groups. The page's rows, flat or as an outline, when left out.
   */
  readonly content?: ExportContent<TRow>;
  /** The grand-total row under "this page", when the grid shows one. */
  readonly totals?: ExportTotalsInput;
}

/**
 * A row's id in an export, read from the grid's rows, a tree's sub-rows included, each with its own id. A row the grid
 * does not hold is given an id of its own (`unlisted-3`), the same each time it is asked for, so no two rows ever share
 * one and none reads "undefined".
 */
export function exportRowIds<TRow>(rows: readonly { readonly original: TRow; readonly id: string }[]): (row: TRow) => string {
  const ids = new Map<TRow, string>(rows.map((row): [TRow, string] => [row.original, row.id]));
  return (row: TRow): string => {
    const known = ids.get(row);
    if (known !== undefined) return known;
    const id = `unlisted-${String(ids.size + 1)}`;
    ids.set(row, id);
    return id;
  };
}

/** How deep each row on screen sits in its tree, read from the grid's rows; a row it does not know sits at the top. */
export function exportRowDepths<TRow>(
  rows: readonly { readonly original: TRow; readonly depth: number }[],
): (row: TRow) => number {
  const depths = new Map<TRow, number>(rows.map((row): [TRow, number] => [row.original, row.depth]));
  return (row: TRow): number => depths.get(row) ?? 0;
}

/** Which rows an export covers. */
export type ExportRowsChoice = "current-page" | "selected" | "all-matching";

/**
 * One choice of rows: how many it holds (`null` when a server does not count), and why it cannot be picked when it
 * cannot. Only the selection can be unavailable; the page is always counted.
 */
export type ExportRowsOption =
  | { readonly rows: "current-page"; readonly count: number; readonly unavailable: null }
  | {
      readonly rows: "selected";
      readonly count: number | null;
      readonly unavailable: "nothing-selected" | "needs-server" | null;
    }
  | { readonly rows: "all-matching"; readonly count: number | null; readonly unavailable: null };

/** What the person chose in the dialog. */
export interface ExportChoices {
  readonly format: ExportFormat;
  readonly rows: ExportRowsChoice;
  readonly columns: ColumnScope;
  readonly values: "raw" | "formatted";
}

/**
 * The values a format starts on: raw for a spreadsheet or JSON, which others calculate with; as shown for CSV and PDF,
 * which people mostly read. The person may pick the other.
 */
export function defaultExportValues(format: ExportFormat): ExportChoices["values"] {
  return format === "xlsx" || format === "json" ? "raw" : "formatted";
}

/** How many rows a selection holds; `null` when everything matching is selected and the total is not known. */
export function selectionCount(selection: GridRowSelection): number | null {
  if (selection.kind === "explicit") return [...selection.ids].length;
  return selection.total === null ? null : Math.max(0, selection.total - [...selection.excluded].length);
}

/** The rows an export can cover: the page always, the selection when the grid selects, everything with a server export. */
export function exportRowsOptions<TRow>(source: DataTableExportSource<TRow>, canExportAll: boolean): readonly ExportRowsOption[] {
  // A pivot on screen is what the page exports, so its rows are what the page holds.
  const count = source.pivot === undefined ? source.currentPage.length : source.pivot.rows.length;
  const page: ExportRowsOption = { rows: "current-page", count, unavailable: null };
  const { selection } = source;
  const selected: readonly ExportRowsOption[] =
    selection === null
      ? []
      : [
          {
            rows: "selected",
            count: selectionCount(selection),
            unavailable:
              selection.kind === "all-matching" && !canExportAll
                ? "needs-server"
                : selectionCount(selection) === 0
                  ? "nothing-selected"
                  : null,
          },
        ];
  const all: readonly ExportRowsOption[] = canExportAll
    ? [{ rows: "all-matching", count: source.matchingCount, unavailable: null }]
    : [];
  return [page, ...selected, ...all];
}

/**
 * The rows a dialog opens on: the selection when it can be exported; else `preferred` when it is offered (every
 * matching row, when a grid's view is only a summary of them); else the page.
 */
export function defaultExportRows(
  options: readonly ExportRowsOption[],
  preferred: ExportRowsChoice = "current-page",
): ExportRowsChoice {
  const available = (rows: ExportRowsChoice): boolean =>
    options.some((option: ExportRowsOption): boolean => option.rows === rows && option.unavailable === null);
  if (available("selected")) return "selected";
  return available(preferred) ? preferred : "current-page";
}

/** How many columns each column choice exports. */
export function exportColumnCounts<TRow>(columns: readonly ExportColumnDefinition<TRow>[]): {
  readonly visible: number;
  readonly all: number;
} {
  return {
    visible: columns.filter((column: ExportColumnDefinition<TRow>): boolean => column.visible ?? true).length,
    all: columns.filter((column: ExportColumnDefinition<TRow>): boolean => column.exportable ?? column.visible ?? true).length,
  };
}

/** The rows of "selected": picked ids, or everything matching less the rows left out (a server export). */
function selectedRowsOf(selection: GridRowSelection | null): ExportCommandInput["rows"] {
  if (selection === null) return { kind: "selected", rowIds: [] };
  return selection.kind === "explicit"
    ? { kind: "selected", rowIds: [...selection.ids] }
    : { kind: "all-matching", excludedIds: [...selection.excluded] };
}

/** The export command of the person's choices over `source`. */
export function exportCommandOf<TRow>(
  choices: ExportChoices,
  source: DataTableExportSource<TRow>,
  fileName: string,
): ExportCommandInput {
  const rows: ExportCommandInput["rows"] =
    choices.rows === "current-page"
      ? { kind: "current-page" }
      : choices.rows === "all-matching"
        ? { kind: "all-matching", excludedIds: [] }
        : selectedRowsOf(source.selection);
  return { kind: "export", format: choices.format, rows, columns: choices.columns, values: choices.values, fileName };
}
