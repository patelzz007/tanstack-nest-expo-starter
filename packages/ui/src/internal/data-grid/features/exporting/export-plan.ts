// What an export from a grid can cover, and the command a person's choices make (spec §5.10, answer 38). The rows are
// the page on screen, the selected rows, or every row the query matches; "every matching row" goes through the
// consumer's server export, because the grid never fetches everything itself. Selecting everything that matches makes
// "selected rows" a server export too, less the rows the person left out. Pure: the dialog only shows these choices.

import type { GridQuery } from "@repo/contracts";
import type {
  ColumnScope,
  ExportColumnDefinition,
  ExportCommandInput,
  ExportFile,
  ExportFormat,
  GridRowSelection,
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
}

/** Which rows an export covers. */
export type ExportRowsChoice = "current-page" | "selected" | "all-matching";

/** One choice of rows: how many it holds, and why it cannot be picked when it cannot. */
export interface ExportRowsOption {
  readonly rows: ExportRowsChoice;
  /** `null` when the count is not known (a server that does not count). */
  readonly count: number | null;
  readonly unavailable: "nothing-selected" | "needs-server" | null;
}

/** What the person chose in the dialog. */
export interface ExportChoices {
  readonly format: ExportFormat;
  readonly rows: ExportRowsChoice;
  readonly columns: ColumnScope;
  readonly values: "raw" | "formatted";
}

/** How many rows a selection holds; `null` when everything matching is selected and the total is not known. */
export function selectionCount(selection: GridRowSelection): number | null {
  if (selection.kind === "explicit") return [...selection.ids].length;
  return selection.total === null ? null : Math.max(0, selection.total - [...selection.excluded].length);
}

/** The rows an export can cover: the page always, the selection when the grid selects, everything with a server export. */
export function exportRowsOptions<TRow>(source: DataTableExportSource<TRow>, canExportAll: boolean): readonly ExportRowsOption[] {
  const page: ExportRowsOption = { rows: "current-page", count: source.currentPage.length, unavailable: null };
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

/** The rows a dialog opens on: the selection when it can be exported, the page otherwise. */
export function defaultExportRows(options: readonly ExportRowsOption[]): ExportRowsChoice {
  const selected = options.find((option: ExportRowsOption): boolean => option.rows === "selected");
  return selected !== undefined && selected.unavailable === null ? "selected" : "current-page";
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
