// The row commands feature (spec §5.8 "row duplication", "row deletion", "soft deletion", "restoration"; Phase 4.4).
// Each row's menu at its end sends a record command through the consumer's `GridCommandPort` (CQRS: the command says
// what to do to which rows, the handler answers applied, rejected or conflict, and the grid reads its rows again):
// duplicate, delete (softly by default, with an Undo notice; for good after a confirmation) and restore. Which commands
// are in flight, what failed and what can be undone is the feature's own state for each table, never a grid slice.
// `rowActions()` is the place for a consumer's own row actions; this feature has its own column and id beside it.

import type { GridCommandPort, GridRowDeleteCommand, GridRowDuplicateCommand, GridRowRestoreCommand } from "@repo/ui-kit-logic";
import {
  type DataTableRowCommandsContext,
  DataTableRowActions,
  DataTableRowCommandState,
} from "@repo/ui/components/data-table/rows/draft-rows/data-table-row-actions";
import { DataTableUndoDelete } from "@repo/ui/components/data-table/rows/draft-rows/data-table-undo-delete";
import { gridRowLabel, type GridRowLabel, type GridRowPredicate } from "@repo/ui/components/data-table/rows/row-label";
import { createGridTableStores } from "@repo/ui/components/data-table/rows/table-store";
import type { RowData } from "@tanstack/react-table";

import { type GridFeature, localisedGridFeature } from "../../grid-feature";
import type { GridColumnDef } from "../../grid-types";
import { newGridCommandId } from "../bulk-actions/grid-command-id";
import { DEFAULT_ROW_COMMANDS_LABELS, type RowCommandsLabels } from "./row-commands-labels";
import { type GridRowCommandsState, noGridRowCommands } from "./row-commands-state";

/** How the row commands behave. */
export interface RowCommandsOptions {
  /** Where the commands go. */
  readonly port: GridCommandPort<GridRowDuplicateCommand | GridRowDeleteCommand | GridRowRestoreCommand>;
  /** `soft` (the default) marks rows deleted and offers Undo; `hard` removes them for good after a confirmation. */
  readonly deleteMode?: "soft" | "hard";
  /** Whether a row was deleted softly, so its menu offers Restore instead of Delete; no row by default. */
  readonly isDeleted?: GridRowPredicate;
  /** Whether the menu offers Duplicate; on by default. */
  readonly duplicate?: boolean;
  /** A new command's id; a random UUID by default. */
  readonly newCommandId?: () => string;
  /** A row's name in the menu's name and the announcements; the first data cell's text by default. */
  readonly rowLabel?: GridRowLabel;
  readonly labels?: Partial<RowCommandsLabels>;
}

/** The id of the row commands' column. */
export const ROW_COMMANDS_COLUMN_ID = "__rowCommands";

/** Duplicate, delete and restore each row through a command port, with busy rows, failures kept and Undo. */
export function rowCommands(options: RowCommandsOptions): GridFeature {
  const rowLabel = options.rowLabel ?? gridRowLabel;
  const stores = createGridTableStores<GridRowCommandsState>(noGridRowCommands);
  return localisedGridFeature(
    (pack): RowCommandsLabels => ({ ...(pack?.rowCommands ?? DEFAULT_ROW_COMMANDS_LABELS), ...options.labels }),
    (labels: RowCommandsLabels): GridFeature => {
      /** What the parts of the table whose state store is `tableStore` share. */
      const contextOf = (tableStore: object): DataTableRowCommandsContext => ({
        store: stores.of(tableStore),
        port: options.port,
        deleteMode: options.deleteMode ?? "soft",
        duplicate: options.duplicate ?? true,
        isDeleted: options.isDeleted ?? ((): boolean => false),
        newCommandId: options.newCommandId ?? newGridCommandId,
        labels,
      });
      return {
        id: "rowCommands",
        requires: [],
        tableFeatures: {},
        slots: {
          trailingColumns: <TData extends RowData>(): readonly GridColumnDef<TData>[] => [
            {
              id: ROW_COMMANDS_COLUMN_ID,
              header: () => <span className="sr-only">{labels.column}</span>,
              meta: { label: labels.column, align: "end" },
              enableSorting: false,
              enableHiding: false,
              enableResizing: false,
              size: 56,
              cell: ({ row, table }) => <DataTableRowActions row={row} context={contextOf(table.store)} label={rowLabel(row)} />,
            },
          ],
          aboveTable: (view) => <DataTableUndoDelete context={contextOf(view.table.store)} runtime={view.runtime} />,
          wrapRow: (element, row, view) => (
            <DataTableRowCommandState key={row.id} store={stores.of(view.table.store)} rowId={row.id}>
              {element}
            </DataTableRowCommandState>
          ),
        },
      };
    },
  );
}
