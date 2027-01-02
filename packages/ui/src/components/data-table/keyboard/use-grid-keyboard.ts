"use no memo";
// ADR-0037: the navigable rows are read from TanStack's row models during render.

// Roving focus for a DataTable in grid mode (spec §5.12, the WAI-ARIA grid pattern). Exactly one cell, or its only
// control, is the tab stop; the keys the spreadsheet's key map resolves to a move (`resolveGridKey`, with the
// platform's shortcut modifier from `webGridPlatform`) move it, mounting a windowed row or column first and
// focusing it once it is there. Enter or F2 moves into a cell with several controls, Tab and Shift+Tab then cycle
// through them, and Escape returns to the cell. Keys a control handles itself (a resize handle's arrows, a text box's
// caret) are left to it. The tab stop is kept by setting `tabindex` on the mounted cells after every render, because
// the window mounts and unmounts them and cells have no state of their own.

import { resolveGridKey } from "@repo/ui-kit-logic";
import { webGridPlatform } from "@repo/ui/internal/data-grid/adapters/platform/web-grid-platform";
import {
  type GridCellPosition,
  nextGridPosition,
} from "@repo/ui/internal/data-grid/features/keyboard-navigation/grid-navigation";
import type { KeyboardNavigationConfig } from "@repo/ui/internal/data-grid/features/keyboard-navigation/keyboard-navigation";
import * as React from "react";

import { attributeValue } from "../virtual/use-window-focus";

/** What the grid's table element gets: its role and its focus and key handlers. */
export interface GridKeyboardProps {
  readonly role: "grid" | undefined;
  readonly onKeyDown: ((event: React.KeyboardEvent<HTMLTableElement>) => void) | undefined;
  readonly onFocus: ((event: React.FocusEvent<HTMLTableElement>) => void) | undefined;
}

/** What the grid needs from the table it navigates. */
export interface GridKeyboardInput {
  readonly config: KeyboardNavigationConfig | undefined;
  readonly table: React.RefObject<HTMLTableElement | null>;
  /** The navigable rows in display order: `header:<depth>` for each header row, then each shown row's id. */
  readonly rowKeys: readonly string[];
  /** The visible leaf columns' ids, in display order. */
  readonly columnIds: readonly string[];
  /** Mounts and scrolls to a body row. */
  readonly revealRow: (rowId: string) => void;
  /** Mounts and scrolls to a column. */
  readonly revealColumn: (columnId: string) => void;
}

/** The active cell: its row key and the visible column the person is in (a spanning header keeps it). */
interface ActiveCell {
  readonly row: string;
  readonly column: number;
}

/** Controls a person can focus, inside a cell. */
const CONTROLS =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [contenteditable="true"], [role="checkbox"], [role="switch"], [role="separator"][aria-valuenow], [role="slider"], [role="combobox"], [role="button"], [tabindex]';

/** An element that can take focus: an HTML control or a focusable SVG drawing. */
type Focusable = HTMLElement | SVGElement;

/** Elements that use the arrows, Home and End themselves. */
const OWNS_KEYS =
  'input:not([type="checkbox"]):not([type="radio"]):not([type="button"]), textarea, select, [contenteditable="true"], [role="combobox"], [role="slider"], [role="spinbutton"], [role="separator"]';

/** The header key of a header row at `depth`. */
function headerKey(depth: number): string {
  return `header:${String(depth)}`;
}

/** The table's own navigable cells: those with a column index in its head and body rows, not in nested tables. */
function cellsOf(table: HTMLTableElement): readonly HTMLElement[] {
  return [...table.querySelectorAll<HTMLElement>(":scope > thead > tr > [aria-colindex], :scope > tbody > tr > [aria-colindex]")];
}

/** Whether `element` can take focus and is not hidden, as a checkbox's hidden native input is. */
function isControl(element: Element): element is Focusable {
  const visible =
    element.closest('[aria-hidden="true"], [hidden], [inert]') === null && element.getAttribute("type") !== "hidden";
  return visible && (element instanceof HTMLElement || element instanceof SVGElement);
}

/** The visible controls in `cell`. */
function controlsOf(cell: HTMLElement): readonly Focusable[] {
  return [...cell.querySelectorAll(CONTROLS)].filter(isControl);
}

/** What focus goes to for `cell`: its only control, or the cell itself. */
function focusTargetOf(cell: HTMLElement): Focusable {
  const [only, ...others] = controlsOf(cell);
  return only !== undefined && others.length === 0 ? only : cell;
}

/** The row key of the row one of the table's own cells sits in. */
function rowKeyOf(cell: HTMLElement): string {
  const row = cell.parentElement;
  if (row?.parentElement?.tagName === "THEAD") return headerKey(Number(row.getAttribute("aria-rowindex")) - 1);
  return String(row?.getAttribute("data-row-id"));
}

/** The 0-based visible columns a cell spans. */
function spanOf(cell: HTMLElement): { readonly first: number; readonly last: number } {
  const first = Number(cell.getAttribute("aria-colindex")) - 1;
  return { first, last: first + Math.max(1, Number(cell.getAttribute("colspan") ?? "1")) - 1 };
}

/** The visible column of `cell` the person is in: the active one when the cell spans it, else its first. */
function columnIn(cell: HTMLElement, active: ActiveCell | null): number {
  const span = spanOf(cell);
  const kept = active?.column ?? -1;
  return kept >= span.first && kept <= span.last ? kept : span.first;
}

/** The cell of `active`, when it is mounted. */
function cellAt(table: HTMLTableElement, active: ActiveCell): HTMLElement | null {
  const depth = active.row.startsWith("header:") ? Number(active.row.slice("header:".length)) : null;
  const row =
    depth === null
      ? table.querySelector(`:scope > tbody > tr[data-row-id="${attributeValue(active.row)}"]`)
      : table.querySelector(`:scope > thead > tr[aria-rowindex="${String(depth + 1)}"]`);
  if (row === null) return null;
  const cells = [...row.querySelectorAll<HTMLElement>(":scope > [aria-colindex]")];
  return (
    cells.find((cell: HTMLElement): boolean => {
      const span = spanOf(cell);
      return span.first <= active.column && active.column <= span.last;
    }) ?? null
  );
}

/** Whether the page around `element` reads right to left. */
function isRtl(element: HTMLElement): boolean {
  return element.closest("[dir]")?.getAttribute("dir") === "rtl";
}

/** Roving focus for the table, when the keyboard navigation feature is on; nothing otherwise. */
export function useGridKeyboard(input: GridKeyboardInput): GridKeyboardProps {
  const { config, table, rowKeys, columnIds, revealRow, revealColumn } = input;
  const active = React.useRef<ActiveCell | null>(null);
  const pending = React.useRef(false);

  /** Makes the active cell (the first header cell by default) the one tab stop, and focuses it when a move waits. */
  const sync = (): void => {
    const element = table.current;
    if (config === undefined || element === null) return;
    const cells = cellsOf(element);
    for (const cell of cells) {
      cell.tabIndex = -1;
      for (const control of controlsOf(cell)) control.tabIndex = -1;
    }
    const current = active.current === null ? null : cellAt(element, active.current);
    const stop = current ?? cells.at(0) ?? null;
    if (stop === null) return;
    const target = focusTargetOf(stop);
    target.tabIndex = 0;
    if (pending.current && current !== null) {
      pending.current = false;
      target.focus({ preventScroll: false });
    }
  };

  React.useLayoutEffect(sync);

  if (config === undefined) return { role: undefined, onKeyDown: undefined, onFocus: undefined };

  /** Moves the active cell to `position`, mounting it first when a window has not. */
  const moveTo = (position: GridCellPosition): void => {
    // The position is inside the grid, so each slice holds exactly one key.
    for (const row of rowKeys.slice(position.row, position.row + 1)) {
      active.current = { row, column: position.column };
      pending.current = true;
      if (!row.startsWith("header:")) revealRow(row);
    }
    for (const columnId of columnIds.slice(position.column, position.column + 1)) revealColumn(columnId);
    sync();
  };

  /** Follows focus into a cell, whether by a click, a tab or a move. */
  const onFocus = (event: React.FocusEvent<HTMLTableElement>): void => {
    if (!(event.target instanceof HTMLElement)) return;
    const cell = event.target.closest<HTMLElement>("[aria-colindex]");
    if (cell === null || !cellsOf(event.currentTarget).includes(cell)) return;
    active.current = { row: rowKeyOf(cell), column: columnIn(cell, active.current) };
    sync();
  };

  /** Moves, enters or leaves cells; keys the focused control handles are left to it. */
  const onKeyDown = (event: React.KeyboardEvent<HTMLTableElement>): void => {
    if (event.defaultPrevented || !(event.target instanceof HTMLElement)) return;
    const target = event.target;
    const cell = target.closest<HTMLElement>("[aria-colindex]");
    if (cell === null || !cellsOf(event.currentTarget).includes(cell)) return;
    const inside = target !== focusTargetOf(cell);
    const controls = controlsOf(cell);
    if (inside) {
      if (event.key === "Escape") {
        event.preventDefault();
        cell.focus();
        return;
      }
      if (event.key === "Tab" && controls.length > 1) {
        event.preventDefault();
        const index = controls.indexOf(target);
        const next = controls.at((index + (event.shiftKey ? -1 : 1) + controls.length) % controls.length);
        next?.focus();
        return;
      }
    }
    if (inside || target.matches(OWNS_KEYS)) return;
    if ((event.key === "Enter" || event.key === "F2") && target === cell) {
      const first = controls.at(0);
      if (first !== undefined) {
        event.preventDefault();
        first.focus();
      }
      return;
    }
    const position = { row: rowKeys.indexOf(rowKeyOf(cell)), column: columnIn(cell, active.current) };
    const command = resolveGridKey(event, {
      platform: webGridPlatform.platform(),
      direction: isRtl(cell) ? "rtl" : "ltr",
    });
    const next =
      command === null
        ? null
        : nextGridPosition(command, position, { rows: rowKeys.length, columns: columnIds.length, pageRows: config.pageRows });
    if (next === null) return;
    event.preventDefault();
    moveTo(next);
  };

  return { role: "grid", onKeyDown, onFocus };
}

/** The navigable row keys: one per header row, then the shown row ids in display order. */
export function navigableRowKeys(headerRowCount: number, rowIds: readonly string[]): readonly string[] {
  return [...Array.from({ length: headerRowCount }, (_, depth: number): string => headerKey(depth)), ...rowIds];
}
