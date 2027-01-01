"use client";

// The Spreadsheet's grid: the WAI-ARIA grid pattern (`role="grid"`, rows, row and column headers, cells), one focus
// stop with `aria-activedescendant` naming the active cell, rows virtualised with the active one always rendered, the
// first column of row numbers and any pinned columns sticky with logical insets (so right-to-left mirrors them). It is
// the edge of the hexagon: pointer, keyboard and clipboard events go through the adapters to the controller.

import {
  a1ColumnLetters,
  activeGridRange,
  gridBoundsContain,
  gridRangeBounds,
  isGridCellSelected,
  workbookCellAddress,
  workbookDisplayText,
  type FormatContext,
  type GridFillDrag,
  type GridPlatformPort,
  type GridRangeBounds,
  type GridSaveState,
  type SpreadsheetWorkbook,
  type WorkbookCellDisplay,
  type WorkbookColumn,
  itemAt,
} from "@repo/ui-kit-logic";
import { cn } from "@repo/ui/lib/utils";
import * as React from "react";

import type { SpreadsheetCapabilities } from "../../internal/data-grid/features/spreadsheet/spreadsheet-features";
import { gridKeyInputOf, spreadsheetEditorKey } from "../../internal/data-grid/features/spreadsheet/spreadsheet-keyboard";
import type { SpreadsheetLabels } from "../../internal/data-grid/features/spreadsheet/spreadsheet-labels";
import { SPREADSHEET_COLUMN_WIDTH } from "../../internal/data-grid/features/spreadsheet/spreadsheet-model";
import {
  spreadsheetEdgeScroll,
  spreadsheetPointerTarget,
  spreadsheetSelectMode,
} from "../../internal/data-grid/features/spreadsheet/spreadsheet-pointer";
import type { SpreadsheetController } from "../../internal/data-grid/features/spreadsheet/use-spreadsheet-controller";
import { useSpreadsheetVirtualizer } from "../../internal/data-grid/features/spreadsheet/use-spreadsheet-virtualizer";
import { toneClass } from "../data-table-cells/shared/cell-style";

/** How tall rows are. */
export type SpreadsheetDensity = "compact" | "default" | "spacious";

/** Row heights per density, in pixels. */
export const SPREADSHEET_ROW_HEIGHT: Readonly<Record<SpreadsheetDensity, number>> = { compact: 28, default: 36, spacious: 44 };

/** The width of the row-number column, in pixels. */
const ROW_HEADER_WIDTH = 56;

/** What the grid draws from. */
export interface SpreadsheetGridProps {
  readonly id: string;
  readonly controller: SpreadsheetController;
  readonly workbook: SpreadsheetWorkbook;
  readonly capabilities: SpreadsheetCapabilities;
  readonly labels: SpreadsheetLabels;
  readonly platform: GridPlatformPort;
  readonly format: FormatContext;
  readonly density: SpreadsheetDensity;
  readonly height: number;
  readonly label: string;
  /** Each column's width, by id. */
  readonly widths: ReadonlyMap<string, number>;
  /** A cell's conditional formatting classes. */
  readonly cellClass: (sheetId: string, rowId: string, columnId: string) => string;
}

/** A cell's element id, for `aria-activedescendant`. */
export function spreadsheetCellId(gridId: string, rowIndex: number, columnIndex: number): string {
  return `${gridId}-r${rowIndex}-c${columnIndex}`;
}

/** A column as the grid draws it: its width and, when pinned, its inline offset from the start or the end. */
interface ColumnPlacement {
  readonly column: WorkbookColumn;
  readonly index: number;
  readonly width: number;
  readonly start: number | null;
  readonly end: number | null;
}

/** The sum of some widths. */
function sum(widths: readonly number[]): number {
  return widths.reduce((total, width) => total + width, 0);
}

/** The placements of a sheet's columns. */
function placements(
  columns: readonly WorkbookColumn[],
  widths: readonly number[],
  pinnedStart: number,
  pinnedEnd: number,
): readonly ColumnPlacement[] {
  return columns.map((column, index): ColumnPlacement => ({
    column,
    index,
    width: sum(widths.slice(index, index + 1)),
    start: index < pinnedStart ? ROW_HEADER_WIDTH + sum(widths.slice(0, index)) : null,
    end: index >= columns.length - pinnedEnd ? sum(widths.slice(index + 1)) : null,
  }));
}

/** The words a save mark reads as. */
function saveWords(labels: SpreadsheetLabels, state: GridSaveState): string {
  if (state === "saving") {
    return labels.saving;
  }
  return state === "failed" ? labels.saveFailed : labels.conflict;
}

const SAVE_MARK: Readonly<Record<GridSaveState, string>> = {
  saving: "border-t-muted-foreground",
  failed: "border-t-destructive",
  conflict: "border-t-warning",
};

const ALIGN: Readonly<Record<"start" | "center" | "end", string>> = {
  start: "justify-start text-start",
  center: "justify-center text-center",
  end: "justify-end text-end",
};

/** The text and classes of a displayed cell. */
function displayClass(display: WorkbookCellDisplay): string {
  switch (display.kind) {
    case "text":
      return cn(ALIGN[display.align], display.tone === null ? null : toneClass(display.tone));
    case "error":
      return "justify-center text-destructive";
    case "invalid":
      return "justify-start text-warning-foreground";
    case "empty":
      return "";
  }
}

/** Whether a cell is inside an outlined area. */
function within(area: GridRangeBounds | null, rowIndex: number, columnIndex: number): boolean {
  return area !== null && gridBoundsContain(area, rowIndex, columnIndex);
}

/** A pinned column's inline offsets. */
function stick(placement: ColumnPlacement): React.CSSProperties {
  return { insetInlineStart: placement.start ?? undefined, insetInlineEnd: placement.end ?? undefined };
}

/** A pinned column's classes, or `null` for a column that scrolls. */
function sticky(placement: ColumnPlacement): string | null {
  return placement.start === null && placement.end === null ? null : "sticky z-10 bg-background";
}

/** The Spreadsheet's grid. */
export function SpreadsheetGrid(props: SpreadsheetGridProps): React.JSX.Element {
  const { id, controller, workbook, capabilities, labels, platform, format, density, height, label, widths, cellClass } = props;
  const { sheet, layout, selection, edit } = controller;
  const sheetId = sheet.id;
  const gridRef = React.useRef<HTMLDivElement>(null);
  const editorRef = React.useRef<HTMLInputElement>(null);
  const dragRef = React.useRef<"cells" | "rows" | "columns" | "fill" | null>(null);
  const fillRef = React.useRef<GridFillDrag | null>(null);
  const rowHeight = SPREADSHEET_ROW_HEIGHT[density];
  const rowCount = layout.rowIds.length;
  const columnWidths = sheet.columns.map((column) => widths.get(column.id) ?? SPREADSHEET_COLUMN_WIDTH);
  const columnPlacements = placements(sheet.columns, columnWidths, layout.pinnedStartColumnCount, layout.pinnedEndColumnCount);
  const template = `${ROW_HEADER_WIDTH}px ${columnWidths.map((width) => `${width}px`).join(" ")}`;
  const totalWidth = ROW_HEADER_WIDTH + sum(columnWidths);
  const active = selection?.active ?? null;
  const bounds = selection === null ? null : gridRangeBounds(activeGridRange(selection), layout);
  const saves = workbook.saveIndex(sheetId);
  const session = edit.session;
  const editing = session.status === "idle" ? null : session;

  const virtualizer = useSpreadsheetVirtualizer({
    count: rowCount,
    rowHeight,
    headerHeight: rowHeight,
    viewportHeight: height,
    keep: active?.rowIndex ?? null,
    getScrollElement: () => gridRef.current,
  });

  const activeRow = active?.rowIndex ?? -1;
  const activeColumn = active?.columnIndex ?? -1;
  const activeId = active === null ? undefined : spreadsheetCellId(id, active.rowIndex, active.columnIndex);
  React.useEffect((): void => {
    if (activeId !== undefined) {
      virtualizer.scrollToIndex(activeRow, { align: "auto" });
      document.getElementById(activeId)?.scrollIntoView({ block: "nearest", inline: "nearest" });
    }
  }, [activeId, activeRow, virtualizer]);

  const wasEditing = React.useRef(false);
  const isEditing = editing !== null;
  const inCell = isEditing && edit.target === "cell";
  React.useEffect((): void => {
    if (inCell) {
      editorRef.current?.focus();
    } else if (wasEditing.current && !isEditing) {
      gridRef.current?.focus();
    }
    wasEditing.current = isEditing;
  }, [inCell, isEditing]);

  const pageRows = (viewport: number): number => Math.max(1, Math.floor((viewport || height) / rowHeight) - 1);

  const onKeyDown = (event: React.KeyboardEvent<HTMLDivElement>): void => {
    if (
      event.target === event.currentTarget &&
      controller.runKey(gridKeyInputOf(event), pageRows(event.currentTarget.clientHeight))
    ) {
      event.preventDefault();
    }
  };

  const onEditorKeyDown = (event: React.KeyboardEvent<HTMLInputElement>): void => {
    const action = spreadsheetEditorKey(event, platform.platform());
    if (action === null) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    if (action.kind === "cancel") {
      controller.cancelEdit();
    } else if (action.kind === "commit-all") {
      controller.commitAll();
    } else {
      controller.commitEdit(action.move);
    }
  };

  const onCopy = (event: React.ClipboardEvent<HTMLDivElement>, cut: boolean): void => {
    if (event.target !== event.currentTarget) {
      return;
    }
    const text = controller.copyText(cut);
    if (text !== null) {
      event.clipboardData.setData("text/plain", text);
      event.preventDefault();
    }
  };

  const onPaste = (event: React.ClipboardEvent<HTMLDivElement>): void => {
    if (event.target !== event.currentTarget) {
      return;
    }
    event.preventDefault();
    controller.pasteText(event.clipboardData.getData("text/plain"));
  };

  const onPointerDown = (event: React.PointerEvent<HTMLDivElement>): void => {
    const target = spreadsheetPointerTarget(event.target);
    if (event.button !== 0 || target === null || target.kind === "editor") {
      return;
    }
    if (isEditing) {
      controller.commitEdit(null);
    }
    const mode = spreadsheetSelectMode(event, platform.platform());
    switch (target.kind) {
      case "fill-handle":
        event.preventDefault();
        dragRef.current = "fill";
        return;
      case "corner":
        controller.selectAll();
        return;
      case "row-header":
        controller.selectRows(target.rowIndex, mode === "extend");
        dragRef.current = "rows";
        return;
      case "column-header":
        controller.selectColumns(target.columnIndex, mode === "extend");
        dragRef.current = "columns";
        return;
      case "cell":
        controller.select(target.rowIndex, target.columnIndex, mode);
        dragRef.current = "cells";
    }
  };

  const onPointerMove = (event: React.PointerEvent<HTMLDivElement>): void => {
    const mode = dragRef.current;
    if (mode === null) {
      return;
    }
    const grid = event.currentTarget;
    const rect = grid.getBoundingClientRect();
    grid.scrollTop += spreadsheetEdgeScroll(event.clientY, rect.top, rect.bottom);
    grid.scrollLeft += spreadsheetEdgeScroll(event.clientX, rect.left, rect.right);
    const target = spreadsheetPointerTarget(event.target);
    if (target?.kind === "cell") {
      if (mode === "fill") {
        fillRef.current = controller.previewFill(target.rowIndex, target.columnIndex);
      } else if (mode === "cells") {
        controller.select(target.rowIndex, target.columnIndex, "extend");
      } else if (mode === "rows") {
        controller.selectRows(target.rowIndex, true);
      } else {
        controller.selectColumns(target.columnIndex, true);
      }
    }
  };

  const endDrag = (): void => {
    const drag = fillRef.current;
    if (dragRef.current === "fill") {
      if (drag === null) {
        controller.endFillPreview();
      } else {
        controller.applyFill(drag);
      }
    }
    dragRef.current = null;
    fillRef.current = null;
  };

  const onDoubleClick = (event: React.MouseEvent<HTMLDivElement>): void => {
    if (spreadsheetPointerTarget(event.target)?.kind === "cell") {
      controller.beginEdit(undefined, "cell");
    }
  };

  const copied = controller.copied;
  const fillPreview = controller.fillPreview;

  const renderCell = (rowIndex: number, placement: ColumnPlacement): React.JSX.Element => {
    const rowId = itemAt(layout.rowIds, rowIndex, "");
    const { column, index: columnIndex } = placement;
    const cellId = spreadsheetCellId(id, rowIndex, columnIndex);
    const isActive = active?.rowIndex === rowIndex && active.columnIndex === columnIndex;
    const editingHere = editing !== null && editing.cell.rowId === rowId && editing.cell.columnId === column.id;
    const display = workbook.display(sheetId, rowId, column.id, format);
    const save = saves?.cell(rowId, column.id) ?? null;
    const selected = isGridCellSelected(selection, layout, rowIndex, columnIndex);
    const address = workbookCellAddress(rowIndex, columnIndex);
    const isFillCorner =
      capabilities.fill && !isEditing && bounds !== null && bounds.bottom === rowIndex && bounds.right === columnIndex;
    const message = editingHere && (editing.status === "invalid" || editing.status === "failed") ? editing.message : null;
    const messageId = `${cellId}-message`;
    return (
      <div
        key={column.id}
        id={cellId}
        role="gridcell"
        aria-colindex={columnIndex + 2}
        aria-selected={capabilities.ranges ? selected : undefined}
        aria-readonly={column.readOnly || undefined}
        aria-invalid={display.kind === "error" || display.kind === "invalid" || undefined}
        data-spreadsheet-part="cell"
        data-row-index={rowIndex}
        data-column-index={columnIndex}
        data-active-cell={isActive}
        data-save={save ?? undefined}
        title={display.kind === "error" ? labels.errorReason(display.reason) : undefined}
        style={stick(placement)}
        className={cn(
          "relative flex items-center overflow-hidden border-e border-b border-border px-2 whitespace-nowrap",
          sticky(placement),
          displayClass(display),
          cellClass(sheetId, rowId, column.id),
          selected && "bg-primary/10 forced-colors:bg-[Highlight] forced-colors:text-[HighlightText]",
          isActive && "z-10 outline-2 -outline-offset-2 outline-primary",
          (within(copied, rowIndex, columnIndex) || within(fillPreview, rowIndex, columnIndex)) &&
            "outline-1 -outline-offset-1 outline-primary outline-dashed",
          save !== null && "border-t-2",
          save !== null && SAVE_MARK[save],
        )}
      >
        {editingHere && edit.target === "cell" ? (
          <input
            ref={editorRef}
            aria-label={labels.cellEditor(address)}
            aria-invalid={message !== null || undefined}
            aria-describedby={message === null ? undefined : messageId}
            data-spreadsheet-part="editor"
            value={editing.draft}
            onChange={(event) => controller.changeDraft(event.target.value)}
            onKeyDown={onEditorKeyDown}
            className="absolute inset-0 z-20 bg-background px-2 text-foreground outline-2 -outline-offset-2 outline-primary"
          />
        ) : (
          <span className="truncate">{editingHere ? editing.draft : workbookDisplayText(display)}</span>
        )}
        {editingHere && editing.status === "validating" ? (
          <span className="absolute start-0 top-full z-30 rounded-sm bg-muted px-2 py-1 text-xs">{labels.checking}</span>
        ) : null}
        {message === null ? null : (
          <span
            id={messageId}
            className="absolute start-0 top-full z-30 rounded-sm bg-destructive px-2 py-1 text-xs whitespace-normal text-destructive-foreground"
          >
            {message}
          </span>
        )}
        {save === null ? null : <span className="sr-only">{saveWords(labels, save)}</span>}
        {isFillCorner ? (
          <span
            aria-hidden="true"
            data-spreadsheet-part="fill-handle"
            className="absolute end-0 bottom-0 z-20 size-2 cursor-crosshair bg-primary"
          />
        ) : null}
      </div>
    );
  };

  return (
    <div
      ref={gridRef}
      id={id}
      role="grid"
      aria-label={label}
      aria-rowcount={rowCount + 1}
      aria-colcount={sheet.columns.length + 1}
      aria-multiselectable={capabilities.ranges || undefined}
      aria-readonly={!capabilities.editing || undefined}
      aria-activedescendant={activeId}
      tabIndex={0}
      onKeyDown={onKeyDown}
      onCopy={(event) => onCopy(event, false)}
      onCut={(event) => onCopy(event, true)}
      onPaste={onPaste}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
      onDoubleClick={onDoubleClick}
      style={{ height, scrollPaddingTop: rowHeight, scrollPaddingInlineStart: ROW_HEADER_WIDTH }}
      className="relative overflow-auto rounded-md border border-border bg-background text-sm outline-none select-none focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-hidden motion-safe:scroll-smooth"
    >
      <div role="rowgroup" className="sticky top-0 z-20" style={{ width: totalWidth }}>
        <div role="row" aria-rowindex={1} className="grid bg-muted" style={{ gridTemplateColumns: template, height: rowHeight }}>
          <div
            role="columnheader"
            aria-colindex={1}
            data-spreadsheet-part="corner"
            className="sticky start-0 z-10 flex items-center justify-center border-e border-b border-border bg-muted"
          >
            <span className="sr-only">{labels.selectAll}</span>
          </div>
          {columnPlacements.map((placement) => (
            <div
              key={placement.column.id}
              role="columnheader"
              aria-colindex={placement.index + 2}
              data-spreadsheet-part="column-header"
              data-column-index={placement.index}
              style={stick(placement)}
              className={cn(
                "flex items-center gap-1 overflow-hidden border-e border-b border-border bg-muted px-2 text-xs font-medium whitespace-nowrap",
                sticky(placement) === null ? null : "sticky z-10",
                activeColumn === placement.index && "text-primary",
              )}
            >
              <span aria-hidden="true" className="text-muted-foreground">
                {a1ColumnLetters(placement.index)}
              </span>
              <span className="truncate">{placement.column.label}</span>
            </div>
          ))}
        </div>
      </div>
      <div role="rowgroup" className="relative" style={{ height: virtualizer.getTotalSize() - rowHeight, width: totalWidth }}>
        {virtualizer.getVirtualItems().map((item) => (
          <div
            key={layout.rowIds.at(item.index)}
            role="row"
            aria-rowindex={item.index + 2}
            className="absolute start-0 top-0 grid"
            style={{
              gridTemplateColumns: template,
              height: rowHeight,
              width: totalWidth,
              transform: `translateY(${item.start - rowHeight}px)`,
            }}
          >
            <div
              role="rowheader"
              aria-colindex={1}
              data-spreadsheet-part="row-header"
              data-row-index={item.index}
              className={cn(
                "sticky start-0 z-10 flex items-center justify-end border-e border-b border-border bg-muted px-2 text-xs text-muted-foreground tabular-nums",
                activeRow === item.index && "text-primary",
              )}
            >
              {item.index + 1}
            </div>
            {columnPlacements.map((placement) => renderCell(item.index, placement))}
          </div>
        ))}
      </div>
    </div>
  );
}
