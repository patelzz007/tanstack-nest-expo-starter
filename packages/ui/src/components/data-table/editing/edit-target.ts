"use no memo";
// ADR-0037: this module reads TanStack's row and column objects, which change in place.

// Which cell an edit is on and what the column says about editing it (spec §5.7): its editor (`meta.editor`, named by
// key like a renderer), whether this row's cell may be edited (`meta.editable`, a flag or a predicate; a `readOnly`
// column never), and how what is typed is checked (`meta.validate`: a zod schema, a function, or both). The cell's
// value is what the rows hold, with any optimistic write over it, so an editor opens on what the person sees.

import {
  type GridCellEditCheck,
  gridCellShownValue,
  gridEditCheckOf,
  type GridEditCell,
  type GridEditValue,
  type GridNumberSeparators,
  toGridEditValue,
  validateGridEditValue,
} from "@repo/ui-kit-logic";
import {
  type CellEditorBehaviour,
  cellEditorBehaviour,
  type CellEditorSpec,
} from "@repo/ui/components/data-table-cells/editors/cell-editor-behaviour";
import type { DataTableEditRow } from "@repo/ui/components/data-table-cells/editors/cell-editor-types";
import type { GridEditingState } from "@repo/ui/internal/data-grid/features/editing/editing-state";
import { gridColumnLabel } from "@repo/ui/internal/data-grid/grid-columns";
import type { GridTableFeatures } from "@repo/ui/internal/data-grid/grid-types";
import { isBooleanValue } from "@repo/ui/lib/core/guards";
import type { CellData, Column, Row, RowData, Table } from "@tanstack/react-table";

import type { GridRowLabel } from "../rows/row-label";

/** What an editor kind needs to know of the viewer. */
export interface DataTableEditViewer {
  readonly separators: GridNumberSeparators;
  readonly timeZone: string;
}

/** One editable cell, resolved: where it is, its editor and how it opens and reads, and its names. */
export interface DataTableEditTarget<TData extends RowData> {
  readonly cell: GridEditCell;
  readonly row: Row<GridTableFeatures, TData>;
  readonly column: Column<GridTableFeatures, TData>;
  readonly spec: CellEditorSpec;
  /** What the cell shows now: the rows' value, or a write on its way over it. */
  readonly shown: GridEditValue;
  readonly behaviour: CellEditorBehaviour;
  readonly check: GridCellEditCheck;
  readonly align: "start" | "center" | "end";
}

/** The row as an editor config reads it. */
export function editRowOf<TData extends RowData>(row: Row<GridTableFeatures, TData>): DataTableEditRow {
  return { id: row.id, value: (columnId: string): GridEditValue => toGridEditValue(row.getValue<CellData>(columnId)) };
}

/** The cell of `row` and `column`, resolved for editing, or `null` when it cannot be edited. */
export function editTargetOf<TData extends RowData>(
  row: Row<GridTableFeatures, TData>,
  column: Column<GridTableFeatures, TData>,
  state: GridEditingState,
  viewer: DataTableEditViewer,
): DataTableEditTarget<TData> | null {
  const meta = column.columnDef.meta;
  const spec = meta?.editor;
  if (spec === undefined) return null;
  // A column the feature leaves alone (`readOnly`) has no editable cells, so it never gets here.
  const editable = meta?.editable ?? true;
  if (!(isBooleanValue(editable) ? editable : editable(row))) return null;
  const cell = { rowId: row.id, columnId: column.id };
  const shown = gridCellShownValue(state.writes, cell, toGridEditValue(row.getValue<CellData>(column.id)));
  const behaviour = cellEditorBehaviour(spec, { ...viewer, row: editRowOf(row), initial: shown });
  const rule = meta?.validateFor?.(editRowOf(row)) ?? meta?.validate ?? {};
  const check = gridEditCheckOf(behaviour.read, (value: GridEditValue) => validateGridEditValue(value, rule));
  return { cell, row, column, spec, shown, behaviour, check, align: meta?.align ?? "start" };
}

/** The cell `rowId` and `columnId` of `table`, resolved for editing, or `null` when it is not there or not editable. */
export function editTargetById<TData extends RowData>(
  table: Table<GridTableFeatures, TData>,
  cell: GridEditCell,
  state: GridEditingState,
  viewer: DataTableEditViewer,
): DataTableEditTarget<TData> | null {
  const row = table.getCoreRowModel().flatRows.find((each: Row<GridTableFeatures, TData>): boolean => each.id === cell.rowId);
  const column = table.getColumn(cell.columnId);
  if (row === undefined || column === undefined) return null;
  return editTargetOf(row, column, state, viewer);
}

/** A cell's column and row in words, for the editor's name and the announcements. */
export function editNamesOf<TData extends RowData>(
  table: Table<GridTableFeatures, TData>,
  rowLabel: GridRowLabel,
  cell: GridEditCell,
): { readonly column: string; readonly row: string } {
  const row = table.getCoreRowModel().flatRows.find((each: Row<GridTableFeatures, TData>): boolean => each.id === cell.rowId);
  const column = table.getColumn(cell.columnId);
  return {
    column: column === undefined ? cell.columnId : gridColumnLabel(column),
    row: row === undefined ? cell.rowId : rowLabel(row),
  };
}

/** The decimal and grouping marks in a number `Intl` wrote, the plain ones for any it left out. */
export function separatorsOfParts(parts: readonly Intl.NumberFormatPart[]): GridNumberSeparators {
  const mark = (type: "decimal" | "group", fallback: string): string =>
    parts.find((part: Intl.NumberFormatPart): boolean => part.type === type)?.value ?? fallback;
  return { decimal: mark("decimal", "."), group: mark("group", ",") };
}

/** The viewer's decimal and grouping marks, as `Intl` writes numbers for `locale`. */
export function numberSeparatorsOf(locale: string): GridNumberSeparators {
  return separatorsOfParts(new Intl.NumberFormat(locale).formatToParts(1_234_567.5));
}
