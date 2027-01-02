// What the workbook scenario tests share: a laid-out viewport (so the grid's row window has rows), a cell of the shown
// sheet found by its workbook ids, the text it shows, the Spreadsheet's status message, a dataset's checks, and a
// scenario drawn over the API's stored dataset (apps/api/src/contexts/showcase-datasets/data), read from its file.
import type { ShowcaseWorkbook, ShowcaseWorkbookCheck } from "@repo/contracts/showcase";
import { render, screen, type RenderResult } from "@testing-library/react";
import { Suspense } from "react";
import type * as React from "react";
import { afterEach, beforeEach, vi } from "vite-plus/test";

import type { ShowcaseApiFake } from "../../../../../../test/showcase/fake-showcase-api";
import { storedApi, storedDataset } from "../../data-table/__tests__/data-table-scenario-api";
import { parseWorkbook, workbookSheet } from "../spreadsheet-scenario-parts";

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

/** The workbook the API stores for a dataset. */
export function storedWorkbook(datasetId: string): ShowcaseWorkbook {
  const workbook = parseWorkbook(storedDataset(datasetId).meta.workbook);
  if (workbook === null) throw new Error(`The stored ${datasetId} has no workbook`);
  return workbook;
}

/** Draws a scenario over the API's stored dataset, as the preview frame does, and waits for its sheet; with the fake API, whose record says what the sheet saved. */
export async function renderScenario(
  datasetId: string,
  element: React.ReactElement,
): Promise<RenderResult & { readonly api: ShowcaseApiFake }> {
  const api = storedApi(datasetId);
  const view = render(<Suspense fallback="Loading the dataset">{element}</Suspense>, { wrapper: api.Providers });
  await screen.findByRole("grid");
  return { ...view, api };
}

/** The checks a workbook states on one sheet. */
export function checksOf(workbook: ShowcaseWorkbook, sheetId: string): ShowcaseWorkbookCheck[] {
  return workbook.checks.filter((check): boolean => check.sheetId === sheetId);
}

/** The cell of the shown sheet at a workbook sheet's row and column, whose order the examples keep. */
export function cellAt(workbook: ShowcaseWorkbook, sheetId: string, rowId: string, columnId: string): HTMLElement {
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
export function shownAt(workbook: ShowcaseWorkbook, sheetId: string, rowId: string, columnId: string): string {
  return cellAt(workbook, sheetId, rowId, columnId).textContent;
}

/** The Spreadsheet's status message. */
export function sheetStatus(): string {
  return screen.getAllByRole("status").at(0)?.textContent ?? "";
}
