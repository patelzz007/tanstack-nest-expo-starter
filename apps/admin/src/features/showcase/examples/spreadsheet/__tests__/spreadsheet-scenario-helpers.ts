// What the workbook scenario tests share: a laid-out viewport (so the grid's row window has rows), a cell of the shown
// sheet found by its workbook ids, the text it shows, the Spreadsheet's status message, and a dataset's checks.
import { screen } from "@testing-library/react";
import { afterEach, beforeEach, vi } from "vite-plus/test";

import type { SampleWorkbook, SampleWorkbookCheck } from "@/features/showcase/sample-data/data-grid";

import { requireWorkbook, workbookSheet } from "../spreadsheet-scenario-parts";

/** Gives every element a 420 by 1024 box, as a browser would lay the grid out. */
export function useSheetViewport(): void {
  beforeEach((): void => {
    vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(420);
    vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(1024);
  });
  afterEach((): void => {
    vi.restoreAllMocks();
  });
}

/** A dataset's workbook. */
export function workbookOf(workbook: (() => SampleWorkbook) | null): SampleWorkbook {
  return requireWorkbook(workbook);
}

/** The checks a workbook states on one sheet. */
export function checksOf(workbook: SampleWorkbook, sheetId: string): SampleWorkbookCheck[] {
  return workbook.checks.filter((check): boolean => check.sheetId === sheetId);
}

/** The cell of the shown sheet at a workbook sheet's row and column, whose order the examples keep. */
export function cellAt(workbook: SampleWorkbook, sheetId: string, rowId: string, columnId: string): HTMLElement {
  const sheet = workbookSheet(workbook, sheetId);
  const row = sheet.rowIds.indexOf(rowId);
  const column = sheet.columnIds.indexOf(columnId);
  const found = screen
    .getByRole("grid")
    .querySelector<HTMLElement>(`[data-row-index="${String(row)}"][data-column-index="${String(column)}"]`);
  if (found === null) {
    throw new Error(`No cell at ${sheetId} ${rowId} ${columnId}`);
  }
  return found;
}

/** The text a cell shows. */
export function shownAt(workbook: SampleWorkbook, sheetId: string, rowId: string, columnId: string): string {
  return cellAt(workbook, sheetId, rowId, columnId).textContent;
}

/** The Spreadsheet's status message. */
export function sheetStatus(): string {
  return screen.getAllByRole("status").at(0)?.textContent ?? "";
}
