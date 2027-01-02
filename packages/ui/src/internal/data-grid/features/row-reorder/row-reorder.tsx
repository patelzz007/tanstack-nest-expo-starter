// The row reorder feature (spec §5.8 "row reordering"; Phase 4.2). The person puts rows in their own order by dragging
// a row's handle (pointer, touch or keyboard, with dnd-kit's sortable list) or with its "Move up" and "Move down"
// buttons. Each move is a `GridRowMoveCommand` sent to the consumer's command port, or to `onMove` for local data; the
// grid shows the order the data has, so a move shows once the consumer's rows change, and a refused move leaves them
// as they were. A sorted grid has no manual order, so moving is off while any column is sorted, and the toolbar says
// why. Pinned rows and child rows of a tree stay where they are.

import type { GridCommandPort, GridRowMoveCommand } from "@repo/ui-kit-logic";
import { gridRowLabel, type GridRowLabel } from "@repo/ui/components/data-table/rows/row-label";
import {
  createRowReorderController,
  DataTableReorderControls,
  DataTableReorderHost,
  DataTableSortableRow,
  INITIAL_ROW_REORDER_STATE,
  type RowReorderState,
} from "@repo/ui/components/data-table/rows/row-reorder/data-table-row-reorder";
import { createGridTableStores } from "@repo/ui/components/data-table/rows/table-store";
import type { RowData } from "@tanstack/react-table";

import { type GridFeature, localisedGridFeature } from "../../grid-feature";
import type { GridColumnDef } from "../../grid-types";
import { newGridCommandId } from "../bulk-actions/grid-command-id";
import { DEFAULT_ROW_REORDER_LABELS, type RowReorderLabels } from "./row-reorder-labels";

/** How the row reorder feature behaves. */
export interface RowReorderOptions {
  /** Where moves go when a server keeps the order: each answer is applied, rejected or a conflict. */
  readonly port?: GridCommandPort<GridRowMoveCommand>;
  /** Told of each move when the rows are local; the consumer reorders its array. Not called when `port` is given. */
  readonly onMove?: (command: GridRowMoveCommand) => void;
  /** Names each command once; a random UUID by default. */
  readonly newCommandId?: () => string;
  /** A row's name in the controls' names and the announcements; the first data cell's text by default. */
  readonly rowLabel?: GridRowLabel;
  readonly labels?: Partial<RowReorderLabels>;
}

/** The id of the reorder feature's column of handles. */
export const ROW_REORDER_COLUMN_ID = "rowReorder";

/** Rows in a manual order, moved by drag and drop or by buttons, as commands to the consumer. */
export function rowReorder(options: RowReorderOptions = {}): GridFeature {
  // One store for every build, so a drag in progress survives a change of language.
  const stores = createGridTableStores<RowReorderState>(() => INITIAL_ROW_REORDER_STATE);
  return localisedGridFeature(
    (pack): RowReorderLabels => ({ ...(pack?.rowReorder ?? DEFAULT_ROW_REORDER_LABELS), ...options.labels }),
    (labels: RowReorderLabels): GridFeature => {
      const controller = createRowReorderController({
        port: options.port,
        onMove: options.onMove,
        newCommandId: options.newCommandId ?? newGridCommandId,
        labels,
        rowLabel: options.rowLabel ?? gridRowLabel,
        stores,
      });
      return {
        id: "rowReorder",
        requires: [],
        tableFeatures: {},
        slots: {
          toolbarStart: (view) =>
            view.runtime.state.sorting.length > 0 ? (
              <p data-slot="data-table-reorder-sorted" className="text-xs text-muted-foreground">
                {labels.sorted}
              </p>
            ) : null,
          leadingColumns: <TData extends RowData>(): readonly GridColumnDef<TData>[] => [
            {
              id: ROW_REORDER_COLUMN_ID,
              header: () => <span className="sr-only">{labels.column}</span>,
              meta: { label: labels.column },
              enableSorting: false,
              enableHiding: false,
              enableResizing: false,
              size: 112,
              cell: ({ row }) => <DataTableReorderControls row={row} controller={controller} />,
            },
          ],
          wrapRow: (element, row) => (
            <DataTableSortableRow key={row.id} row={row} controller={controller}>
              {element}
            </DataTableSortableRow>
          ),
          keepMounted: {
            rowIds: (table) => {
              const { dragging } = stores.of(table.store).get();
              return dragging === null ? [] : [dragging];
            },
            subscribe: (table, listener) => stores.of(table.store).subscribe(listener),
          },
          wrapTable: (children, view) => (
            <DataTableReorderHost view={view} controller={controller}>
              {children}
            </DataTableReorderHost>
          ),
        },
      };
    },
  );
}
