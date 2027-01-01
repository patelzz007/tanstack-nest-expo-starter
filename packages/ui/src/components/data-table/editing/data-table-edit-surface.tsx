"use client";
"use no memo";
// ADR-0037: this module reads TanStack's table, which changes in place.

// The keys and the pointer that start an edit, around the table (spec §5.7). On a focused editable cell, Enter or F2
// opens its editor, and a typed character opens it with that character; Cmd/Ctrl+Z undoes the last edit and
// Cmd/Ctrl+Shift+Z or Cmd/Ctrl+Y redoes it, read through the grid's one key map (`resolveGridKey`). A double-click opens
// the editor, and so does a click on a cell that already had focus, so the first click only moves focus. The keys are
// heard before the roving focus hears them, which leaves every other key to it.

import { gridCellKeyAction, pruneGridCellWrites, resolveGridKey, toGridEditValue } from "@repo/ui-kit-logic";
import { useDataTableCellFormat } from "@repo/ui/components/data-table-cells/shared/cell-format-context";
import { webGridPlatform } from "@repo/ui/internal/data-grid/adapters/platform/web-grid-platform";
import type { GridView } from "@repo/ui/internal/data-grid/grid-runtime";
import type { CellData, RowData } from "@tanstack/react-table";
import * as React from "react";

import type { GridRowLabel } from "../rows/row-label";
import {
  type DataTableEditingContext,
  type DataTableEditingVoice,
  openCellEditor,
  redoCellEdit,
  undoCellEdit,
} from "./edit-controller";
import { editNamesOf, editTargetById, numberSeparatorsOf } from "./edit-target";

/** The props of `DataTableEditSurface`. */
export interface DataTableEditSurfaceProps<TData extends RowData> {
  readonly view: GridView<TData>;
  readonly editing: DataTableEditingContext;
  readonly rowLabel: GridRowLabel;
  readonly children: React.ReactNode;
}

/** The body cell `target` is, when it is a cell itself, not something inside one. */
function bodyCellOf(target: EventTarget | null): HTMLTableCellElement | null {
  return target instanceof HTMLTableCellElement && target.closest("tbody") !== null ? target : null;
}

/** The body cell `target` is, when it is one of the table's editable cells. */
function editableCellOf(target: EventTarget | null): HTMLTableCellElement | null {
  const cell = bodyCellOf(target);
  return (cell?.querySelector('[data-slot="data-table-editable-cell"]:not([data-inline])') ?? null) === null ? null : cell;
}

/** The table cell an event happened in, or `null`. */
export function closestCellOf(target: EventTarget | null): HTMLTableCellElement | null {
  return target instanceof Element ? target.closest("td") : null;
}

/** The cell's row and column ids, from the attributes the body renders. */
export function cellIdsOf(cell: HTMLTableCellElement): { readonly rowId: string; readonly columnId: string } | null {
  const rowId = cell.parentElement?.getAttribute("data-row-id") ?? null;
  const columnId = cell.getAttribute("data-column-id");
  return rowId === null || columnId === null ? null : { rowId, columnId };
}

/** Starts edits from the keyboard and the pointer, and undoes and redoes them, for the table inside. */
export function DataTableEditSurface<TData extends RowData>(props: DataTableEditSurfaceProps<TData>): React.JSX.Element {
  const { view, editing, rowLabel, children } = props;
  const { table, runtime } = view;
  const format = useDataTableCellFormat();
  // The cell that had focus before the pointer went down on it, so a click on it (not the click that focused it) edits.
  const focusedBefore = React.useRef<Element | null>(null);
  // Once the rows hold what a saved write wrote (the consumer updated them, or a refetch brought them), the cell reads
  // the rows again, so a later change to the rows shows. Checked after each render of the table.
  React.useEffect((): void => {
    const state = editing.store.get();
    const writes = pruneGridCellWrites(state.writes, (cell) => {
      const row = table.getCoreRowModel().flatRows.find((each) => each.id === cell.rowId);
      return row === undefined ? undefined : toGridEditValue(row.getValue<CellData>(cell.columnId));
    });
    if (writes !== state.writes) editing.store.update((current) => ({ ...current, writes }));
  });
  const voice: DataTableEditingVoice = {
    announce: runtime.announce,
    names: (cell) => editNamesOf(table, rowLabel, cell),
  };

  /** Opens the editor on `cell`, with a typed character when there is one, when the cell can be edited. */
  const start = (cell: HTMLTableCellElement, seed: string | null): boolean => {
    const ids = cellIdsOf(cell);
    const state = editing.store.get();
    if (ids === null || state.session.status !== "idle") return false;
    const viewer = { separators: numberSeparatorsOf(format.region.locale), timeZone: format.region.timeZone };
    const target = editTargetById(table, ids, state, viewer);
    // A switch is never opened (its cell is not one of these); a picker does not open on a typed character.
    if (target === null || (seed !== null && !target.behaviour.typeToEdit)) return false;
    openCellEditor(editing, voice, {
      cell: target.cell,
      initial: target.shown,
      draft: target.behaviour.draftOf(target.shown, seed),
      surface: "table",
      seeded: seed !== null,
    });
    return true;
  };

  const onKeyDownCapture = (event: React.KeyboardEvent<HTMLDivElement>): void => {
    if (bodyCellOf(event.target) === null || event.nativeEvent.isComposing) return;
    const command = resolveGridKey(event, { platform: webGridPlatform.platform(), direction: "ltr" });
    const action = gridCellKeyAction(command);
    if (action === null) return;
    if (action.kind === "start") {
      const cell = editableCellOf(event.target);
      if (cell !== null && start(cell, action.seed)) event.preventDefault();
      return;
    }
    event.preventDefault();
    if (action.kind === "undo") undoCellEdit(editing, voice);
    else redoCellEdit(editing, voice);
  };

  const onPointerDownCapture = (): void => {
    focusedBefore.current = document.activeElement;
  };

  const onClick = (event: React.MouseEvent<HTMLDivElement>): void => {
    const cell = editableCellOf(closestCellOf(event.target));
    if (cell !== null && focusedBefore.current === cell) start(cell, null);
  };

  const onDoubleClick = (event: React.MouseEvent<HTMLDivElement>): void => {
    const cell = editableCellOf(closestCellOf(event.target));
    if (cell !== null) start(cell, null);
  };

  return (
    // Keys and clicks reach this wrapper from the cells inside, which carry their own roles and names.
    <div
      data-slot="data-table-edit-surface"
      className="contents"
      onKeyDownCapture={onKeyDownCapture}
      onPointerDownCapture={onPointerDownCapture}
      onClick={onClick}
      onDoubleClick={onDoubleClick}
    >
      {children}
    </div>
  );
}
