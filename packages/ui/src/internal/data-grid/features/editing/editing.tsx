// The editing feature (spec §5.7): a DataTable's cells edited in place. A column opts in with an editor
// (`meta.editor: cellEditor("number", {})`), may say which rows' cells can be edited (`meta.editable`) and how a value
// is checked (`meta.validate`, a zod schema or a function). Every change is a `cell.edit` command through the
// consumer's `GridCommandPort` (CQRS): the cell shows the new value at once and rolls back when the handler refuses
// it or reports a conflict, and its row flashes saved or refused. Local rows with no port edit through `onCellEdit`.
// Undo and redo (100 steps by default) send the earlier value back as new commands. The editors are the kit's own
// controls; the keys are the grid's key map's, so it needs the keyboard navigation feature.

import type { GridCellEditCommand, GridCommandPort, GridEditRule } from "@repo/ui-kit-logic";
import type { CellEditorSpec } from "@repo/ui/components/data-table-cells/editors/cell-editor-behaviour";
import type { DataTableEditRow } from "@repo/ui/components/data-table-cells/editors/cell-editor-types";
import { DataTableEditHistory } from "@repo/ui/components/data-table/editing/data-table-edit-history";
import { DataTableEditSurface } from "@repo/ui/components/data-table/editing/data-table-edit-surface";
import { DataTableEditableCell } from "@repo/ui/components/data-table/editing/data-table-editable-cell";
import { DataTableEditedRow } from "@repo/ui/components/data-table/editing/data-table-edited-row";
import type { DataTableCellEdit, DataTableEditingContext } from "@repo/ui/components/data-table/editing/edit-controller";
import { gridRowLabel, type GridRowLabel, type GridRowPredicate } from "@repo/ui/components/data-table/rows/row-label";
import { createGridTableStores } from "@repo/ui/components/data-table/rows/table-store";
import type { CellContext, CellData, GroupColumnDef, RowData } from "@tanstack/react-table";
import { z } from "zod";

import { type GridFeature, localisedGridFeature } from "../../grid-feature";
import type { GridView } from "../../grid-runtime";
import type { GridColumnDef, GridTableFeatures } from "../../grid-types";
import { newGridCommandId } from "../bulk-actions/grid-command-id";
import { DEFAULT_EDITING_LABELS, type EditingLabels, type EditingProblemLabels } from "./editing-labels";
import { type GridEditingState, initialGridEditingState } from "./editing-state";

export type { DataTableCellEdit } from "@repo/ui/components/data-table/editing/edit-controller";

declare module "../../grid-types" {
  interface GridColumnMeta {
    /** The column's editor, named by key with `cellEditor`; the editing feature edits only columns that have one. */
    readonly editor?: CellEditorSpec;
    /** Whether a row's cell can be edited: every row's by default, when the column has an editor. */
    readonly editable?: boolean | GridRowPredicate;
    /** How an edited value is checked before it is sent: a zod schema, a function, or both (the schema first). */
    readonly validate?: GridEditRule;
    /**
     * The rule for one row's cell, when it depends on the rest of the row (a limit no more than what was asked for);
     * it takes the place of `validate`.
     */
    readonly validateFor?: (row: DataTableEditRow) => GridEditRule;
  }
}

/** How the editing feature behaves. */
export interface EditingOptions {
  /** Where the edits go, as `cell.edit` commands. Leave it out for local rows, with `onCellEdit`. */
  readonly port?: GridCommandPort<GridCellEditCommand>;
  /** Told each change that took: the consumer of local rows updates them here. Told after the port applied it too. */
  readonly onCellEdit?: (edit: DataTableCellEdit) => void;
  /** Undo and redo: `{ limit }` steps (100 by default, at most 1000), or `false` for none. */
  readonly history?: { readonly limit?: number } | false;
  /** A new command's id; a random UUID by default. */
  readonly newCommandId?: () => string;
  /** A row's name in the editor's name and the announcements; the first data cell's text by default. */
  readonly rowLabel?: GridRowLabel;
  readonly labels?: Partial<Omit<EditingLabels, "problem">> & { readonly problem?: Partial<EditingProblemLabels> };
}

const GroupShape = z.object({ columns: z.array(z.looseObject({})) });

/** Whether a column definition is a group of columns. */
function isGroupColumn<TData extends RowData>(
  column: GridColumnDef<TData>,
): column is GroupColumnDef<GridTableFeatures, TData, CellData> & { readonly columns: readonly GridColumnDef<TData>[] } {
  return GroupShape.safeParse(column).success;
}

/** The columns with `wrap` applied to every leaf that has an editor, inside its groups. */
function withEditors<TData extends RowData>(
  columns: readonly GridColumnDef<TData>[],
  wrap: (column: GridColumnDef<TData>) => GridColumnDef<TData>,
): readonly GridColumnDef<TData>[] {
  return columns.map((column: GridColumnDef<TData>): GridColumnDef<TData> => {
    if (isGroupColumn(column)) return { ...column, columns: [...withEditors(column.columns, wrap)] };
    return column.meta?.editor === undefined || column.meta.readOnly === true ? column : wrap(column);
  });
}

/** Cells edited in place, through a command port or `onCellEdit`, with validation, undo and redo. */
export function editing(options: EditingOptions = {}): GridFeature {
  const rowLabel = options.rowLabel ?? gridRowLabel;
  const limit = options.history === false ? undefined : options.history?.limit;
  const stores = createGridTableStores<GridEditingState>(() => initialGridEditingState(limit));
  return localisedGridFeature(
    (pack): EditingLabels => {
      const base = pack?.editing ?? DEFAULT_EDITING_LABELS;
      return { ...base, ...options.labels, problem: { ...base.problem, ...options.labels?.problem } };
    },
    (labels: EditingLabels): GridFeature => {
      /** What the parts of the table whose state store is `tableStore` share. */
      const contextOf = (tableStore: object): DataTableEditingContext => ({
        store: stores.of(tableStore),
        port: options.port ?? null,
        onCellEdit: options.onCellEdit ?? null,
        history: options.history !== false,
        newCommandId: options.newCommandId ?? newGridCommandId,
        labels,
      });
      return {
        id: "editing",
        requires: ["keyboardNavigation"],
        tableFeatures: {},
        transformColumns: <TData extends RowData>(columns: readonly GridColumnDef<TData>[]): readonly GridColumnDef<TData>[] =>
          withEditors(columns, (column: GridColumnDef<TData>): GridColumnDef<TData> => {
            const own = column.cell;
            return {
              ...column,
              cell: (context: CellContext<GridTableFeatures, TData, CellData>) => (
                <DataTableEditableCell
                  context={context}
                  render={own}
                  editing={contextOf(context.table.store)}
                  rowLabel={rowLabel}
                />
              ),
            };
          }),
        slots: {
          ...(options.history === false
            ? {}
            : {
                toolbarEnd: <TData extends RowData>(view: GridView<TData>) => (
                  <DataTableEditHistory view={view} editing={contextOf(view.table.store)} rowLabel={rowLabel} />
                ),
              }),
          wrapTable: (children, view) => (
            <DataTableEditSurface view={view} editing={contextOf(view.table.store)} rowLabel={rowLabel}>
              {children}
            </DataTableEditSurface>
          ),
          wrapRow: (element, row, view) => (
            <DataTableEditedRow key={row.id} store={stores.of(view.table.store)} rowId={row.id}>
              {element}
            </DataTableEditedRow>
          ),
        },
      };
    },
  );
}
