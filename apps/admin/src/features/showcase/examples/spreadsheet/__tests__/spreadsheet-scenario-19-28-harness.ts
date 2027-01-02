// What the workbook scenarios' tests share: a laid-out viewport (jsdom lays nothing out, so the grid's windows would
// hold no cells) and finding a cell by its A1 address on the sheet shown.
import { screen } from "@testing-library/react";
import { afterEach, beforeEach, vi } from "vite-plus/test";

/** Gives every element a 520 by 4000 box, wide enough that every column of a sheet is drawn. */
export function useWideViewport(): void {
  beforeEach((): void => {
    vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(520);
    vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(4000);
  });
  afterEach((): void => {
    vi.restoreAllMocks();
  });
}

/** The cell at an A1 address (`B2`: column B, the second row) on the sheet shown. */
export function sheetCell(address: string): HTMLElement {
  const match = /^(?<column>[A-Z])(?<row>\d+)$/u.exec(address);
  const columnIndex = (match?.groups?.["column"] ?? "A").charCodeAt(0) - "A".charCodeAt(0);
  const rowIndex = Number(match?.groups?.["row"] ?? "1") - 1;
  const found = screen
    .getByRole("grid")
    .querySelector<HTMLElement>(`[data-row-index="${String(rowIndex)}"][data-column-index="${String(columnIndex)}"]`);
  if (found === null) throw new Error(`No cell ${address}`);
  return found;
}

/** The text the cell at an A1 address shows. */
export function shownAt(address: string): string {
  return sheetCell(address).textContent ?? "";
}

/** The sheet tabs' names, in order. */
export function tabNames(): string[] {
  return screen.getAllByRole("tab").map((tab): string => tab.textContent ?? "");
}

/** The Spreadsheet's status message. */
export function statusText(): string {
  return screen.getAllByRole("status").at(0)?.textContent ?? "";
}
