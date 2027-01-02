// What the showcase's tables pass the native DataTable and DataGrid (#51): a dataset's read port, facet port, command
// port and server export, over the showcase's application layer. The API sorts, filters, searches, pages, counts,
// changes and exports the rows; the table on the phone only shows a page.

import type { GridQuery, ShowcaseCellValue } from "@repo/contracts";
import {
  type GridCommandPort,
  type GridFacetPort,
  type GridQueryPort,
  type GridTransactionCommand,
  gridTransactionCommand,
  type SelectionScope,
} from "@repo/ui-kit-logic";
import type {
  DataTableServerExport,
  DataTableServerExportAnswer,
  DataTableServerExportRequest,
} from "@repo/ui-native/components/data-table";
import { useGridTimeZone } from "@repo/ui-native/lib/grid-time-zone";
import * as React from "react";

import {
  readEveryMatchingRow,
  type ShowcaseRowChangeInput,
  type ShowcaseRowParser,
  useShowcaseCsvExport,
  useShowcaseDatasetFacets,
  useShowcaseDatasetSource,
  useShowcaseRowCommands,
  withoutExcluded,
} from "../application/showcase-datasets";

/**
 * The row changes a table's edit makes: each `set-cells` cell is one field of its row, a row's fields sent together,
 * with no version (the last write wins: a showcase row has one editor). A table sends no other command here, so any
 * other is refused.
 */
export function showcaseRowChangesOf(datasetId: string, command: GridTransactionCommand): ShowcaseRowChangeInput[] | null {
  const byRow = new Map<string, Map<string, ShowcaseCellValue>>();
  for (const step of command.transaction.commands) {
    if (step.type !== "set-cells") {
      return null;
    }
    for (const cell of step.cells) {
      const fields = byRow.get(cell.rowId) ?? new Map<string, ShowcaseCellValue>();
      fields.set(cell.columnId, cell.value);
      byRow.set(cell.rowId, fields);
    }
  }
  return [...byRow].map(([rowId, fields]): ShowcaseRowChangeInput => {
    const only = fields.size === 1 ? [...fields.keys()].at(0) : undefined;
    const changes = Object.fromEntries(fields);
    return only === undefined
      ? { datasetId, rowId, changes, version: null }
      : { datasetId, rowId, columnId: only, changes, version: null };
  });
}

/** One dataset's command port for a table's edits: each changed row is one `PATCH`. */
export function useShowcaseCellCommands(datasetId: string): GridCommandPort<GridTransactionCommand> {
  const route = React.useCallback(
    (command: GridTransactionCommand): ShowcaseRowChangeInput[] | null => showcaseRowChangesOf(datasetId, command),
    [datasetId],
  );
  return useShowcaseRowCommands(route);
}

/** How many bulk changes this app has sent, for each one's command id. */
let bulkChanges = 0;

/**
 * Sets the same fields on each of `rowIds` as one transaction through `commands` (one `PATCH` a row), and answers
 * whether the API applied it (never throws). The table reads its page again when the change settles.
 */
export async function changeShowcaseRows(
  commands: GridCommandPort<GridTransactionCommand>,
  rowIds: readonly string[],
  changes: Readonly<Record<string, ShowcaseCellValue>>,
): Promise<boolean> {
  const cells = rowIds.flatMap((rowId: string) =>
    Object.entries(changes).map(([columnId, value]) => ({ rowId, columnId, value })),
  );
  if (cells.length === 0) {
    return false;
  }
  bulkChanges += 1;
  const command = gridTransactionCommand({
    id: `showcase-bulk-${String(bulkChanges)}`,
    origin: "bulk-action",
    commands: [{ type: "set-cells", cells }],
  });
  // A command that could not be delivered is one that was not applied: the caller says so either way.
  const result = await commands.execute(command, {}).catch(() => null);
  return result?.kind === "applied";
}

/** What a table tells its caller so a bulk action can reach every matching row, and the rows it reaches. */
export interface ShowcaseBulkTarget<TRow> {
  readonly onQueryChange: (query: GridQuery) => void;
  readonly onSelectionChange: (selection: SelectionScope) => void;
  /**
   * The rows a bulk action reaches: the ticked rows; or, with every matching row selected, each row the table's query
   * matches less the ones unticked (read from the API, which still filters and searches them).
   */
  readonly rowsOf: (selected: readonly TRow[]) => Promise<readonly TRow[]>;
  /** The ids of those rows. */
  readonly idsOf: (selected: readonly TRow[]) => Promise<string[]>;
}

/** Follows a table's query and selection, for bulk actions on every matching row. */
export function useShowcaseBulkTarget<TRow>(
  source: GridQueryPort<TRow>,
  getRowId: (row: TRow) => string,
  rowIdField = "id",
): ShowcaseBulkTarget<TRow> {
  const query = React.useRef<GridQuery | null>(null);
  const scope = React.useRef<SelectionScope | null>(null);
  const onQueryChange = React.useCallback((next: GridQuery): void => {
    query.current = next;
  }, []);
  const onSelectionChange = React.useCallback((next: SelectionScope): void => {
    scope.current = next;
  }, []);
  const rowsOf = React.useCallback(
    async (selected: readonly TRow[]): Promise<readonly TRow[]> => {
      const held = scope.current;
      const match = query.current;
      if (held === null || held.kind === "explicit" || match === null) {
        return selected;
      }
      const filter = withoutExcluded(match.filter, rowIdField, [...held.excluded]);
      return readEveryMatchingRow(source, { ...match, filter }, new AbortController().signal);
    },
    [rowIdField, source],
  );
  const idsOf = React.useCallback(
    async (selected: readonly TRow[]): Promise<string[]> => (await rowsOf(selected)).map(getRowId),
    [getRowId, rowsOf],
  );
  return { onQueryChange, onSelectionChange, rowsOf, idsOf };
}

/** The field's own name as its header, for a table whose exports need no other. */
function fieldHeader(field: string): string {
  return field;
}

/**
 * One dataset's server export for a table: the API writes CSV itself; for the other formats the rows are read, page
 * by page, through the read port (the API still filters and sorts them) and the table writes the file. `rowIdField`
 * is the dataset's id field, for the rows taken out of "every matching row".
 */
export function useShowcaseServerExport<TRow>(
  datasetId: string,
  source: GridQueryPort<TRow>,
  rowIdField = "id",
  headerOf: (field: string) => string = fieldHeader,
): DataTableServerExport<TRow> {
  const exportCsv = useShowcaseCsvExport(datasetId);
  const timeZone = useGridTimeZone();
  return React.useCallback(
    async (request: DataTableServerExportRequest): Promise<DataTableServerExportAnswer<TRow>> => {
      const match = { ...request.query, filter: withoutExcluded(request.query.filter, rowIdField, request.excludedIds) };
      if (request.format !== "csv") {
        return { kind: "rows", rows: await readEveryMatchingRow(source, match, request.signal) };
      }
      const columns = request.fields.map((field: string) => ({ field, header: headerOf(field) }));
      const file = await exportCsv({ match, columns, timeZone, signal: request.signal });
      return {
        kind: "file",
        file: { format: "csv", filename: `${request.fileName}.csv`, mimeType: file.mediaType, text: file.text },
      };
    },
    [exportCsv, headerOf, rowIdField, source, timeZone],
  );
}

/** Everything a server-backed DataTable takes from one dataset. */
export interface ShowcaseTableSource<TRow> {
  readonly source: GridQueryPort<TRow>;
  readonly facets: GridFacetPort;
  readonly commands: GridCommandPort<GridTransactionCommand>;
  readonly serverExport: DataTableServerExport<TRow>;
}

/** One dataset's read, facet, command and export ports, for a table's props. `rowSchema` must be a module constant. */
export function useShowcaseTable<TRow>(datasetId: string, rowSchema: ShowcaseRowParser<TRow>): ShowcaseTableSource<TRow> {
  const source = useShowcaseDatasetSource(datasetId, rowSchema);
  const facets = useShowcaseDatasetFacets(datasetId);
  const commands = useShowcaseCellCommands(datasetId);
  const serverExport = useShowcaseServerExport(datasetId, source);
  return { source, facets, commands, serverExport };
}
