"use client";
"use no memo";
// The React Compiler leaves this module alone (ADR-0037): TanStack's table changes in place, so a memoised read of it
// would go stale.

// The selection column's checkboxes (spec §5.8). A row's checkbox ticks its row; with Shift it ticks or unticks every
// visible row from the last one changed (TanStack's range selection), and Space toggles it from the keyboard. The
// header's checkbox ticks the whole page, shows a dash when only some of it is ticked, and unticking it while every
// matching row is selected clears the selection. In single mode a tick replaces the selected row, and the header only
// names the column. A view that selects its own way (the grouped view, whose groups select by query) puts its own
// checkbox in the header through `DataTableSelectAllContext`.

import { Checkbox } from "@repo/ui/components/checkbox";
import type { RowSelectionConfig } from "@repo/ui/internal/data-grid/features/row-selection/row-selection-config";
import { useGridRuntime } from "@repo/ui/internal/data-grid/grid-runtime";
import type { GridTableFeatures } from "@repo/ui/internal/data-grid/grid-types";
import type { Row, RowData, Table } from "@tanstack/react-table";
import * as React from "react";

import { useSelectionAnnouncer } from "./data-table-selection-announcer";

/** Whether Shift was held for the click or key that changed a checkbox. */
export function shiftHeld(event: Event): boolean {
  return event instanceof MouseEvent || event instanceof KeyboardEvent ? event.shiftKey : false;
}

/** The props of `DataTableRowCheckbox`. */
export interface DataTableRowCheckboxProps<TData extends RowData> {
  readonly row: Row<GridTableFeatures, TData>;
  readonly config: RowSelectionConfig;
}

/** Ticks or unticks one row, or with Shift the visible rows from the last one changed. */
export function DataTableRowCheckbox<TData extends RowData>({
  row,
  config,
}: DataTableRowCheckboxProps<TData>): React.JSX.Element {
  const runtime = useGridRuntime();
  const announcer = useSelectionAnnouncer();
  const { selection } = runtime;

  /** Hands the change to TanStack, or in single mode replaces the selection with this row. */
  const onCheckedChange = (checked: boolean, details: { readonly event: Event }): void => {
    announcer.expect();
    if (config.mode === "single") {
      runtime.update(
        "rowSelection",
        (previous) => selection.setRows(checked ? selection.clear() : previous, [row.id], checked),
        "user",
      );
      return;
    }
    // TanStack's handler reads a checkbox input's `checked` and the event's Shift; the kit's checkbox is a button.
    row.getToggleSelectedHandler()({ target: { checked }, shiftKey: shiftHeld(details.event) });
  };

  return (
    <Checkbox
      data-slot="data-table-row-checkbox"
      aria-label={config.labels.selectRow(config.rowLabel(row))}
      checked={selection.isSelected(runtime.state.rowSelection, row.id)}
      disabled={!row.getCanSelect()}
      onCheckedChange={onCheckedChange}
    />
  );
}

/** The props of `DataTableSelectPageCheckbox`. */
export interface DataTableSelectPageCheckboxProps<TData extends RowData> {
  readonly table: Table<GridTableFeatures, TData>;
  readonly config: RowSelectionConfig;
}

/** What the header's checkbox is replaced with, inside a view that selects its own way; nothing elsewhere. */
export const DataTableSelectAllContext = React.createContext<React.ReactNode>(null);

/** The header's checkbox: the page's, or the one the view around it gives. */
export function DataTableSelectPageCheckbox<TData extends RowData>(
  props: DataTableSelectPageCheckboxProps<TData>,
): React.JSX.Element {
  const replaced = React.use(DataTableSelectAllContext);
  return replaced === null ? <SelectPageCheckbox {...props} /> : <>{replaced}</>;
}

/** Ticks or unticks every selectable row of the page; a dash when some are ticked. */
function SelectPageCheckbox<TData extends RowData>({
  table,
  config,
}: DataTableSelectPageCheckboxProps<TData>): React.JSX.Element {
  const runtime = useGridRuntime();
  const announcer = useSelectionAnnouncer();
  if (config.mode === "single") return <span className="sr-only">{config.labels.column}</span>;
  const all = table.getIsAllPageRowsSelected();
  const some = table.getIsSomePageRowsSelected();
  const selectable = table.getRowModel().rows.some((row: Row<GridTableFeatures, TData>): boolean => row.getCanSelect());

  /** Ticks or unticks the page; unticking every matching row clears the selection. */
  const onCheckedChange = (checked: boolean): void => {
    announcer.expect();
    if (!checked && runtime.state.rowSelection.kind === "all-matching") {
      runtime.update("rowSelection", runtime.selection.clear(), "user");
      return;
    }
    table.toggleAllPageRowsSelected(checked);
  };

  return (
    <Checkbox
      data-slot="data-table-select-page"
      aria-label={config.labels.selectPage}
      checked={all}
      indeterminate={!all && some}
      disabled={!selectable}
      onCheckedChange={onCheckedChange}
    />
  );
}
