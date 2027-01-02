// Shared records, columns and helpers for the Spreadsheet's tests.
import {
  createMemoryGridWarnings,
  staticGridPlatform,
  gridOk,
  type GridClipboard,
  type GridClipboardError,
  type GridResult,
  type GridIdGenerator,
  type GridPlatform,
} from "@repo/ui-kit-logic";
import type { SpreadsheetColumn } from "@repo/ui/components/spreadsheet";
import { fireEvent, render, screen, waitFor, within, type RenderResult } from "@testing-library/react";
import userEvent, { type UserEvent } from "@testing-library/user-event";
import { afterEach, beforeEach, vi } from "vite-plus/test";

import { ServedSpreadsheet, type ServedSpreadsheetProps } from "../../../../test/served-spreadsheet";

/** Gives every element a 420 by 1024 box, as a browser would lay the grid out, so the row window has rows. */
export function useViewport(height = 420): void {
  beforeEach(() => {
    vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(height);
    vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(1024);
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });
}

/** One budget line. */
export interface Line {
  readonly id: string;
  readonly item: string;
  readonly amount: number | string | null;
  readonly code?: string;
}

export const LINES: readonly Line[] = [
  { id: "rent", item: "Rent", amount: 1200, code: "R" },
  { id: "food", item: "Food", amount: 400, code: "F" },
  { id: "fun", item: "Fun", amount: 100, code: "X" },
  { id: "total", item: "Total", amount: "=SUM(B1:B3)", code: "T" },
];

export const COLUMNS: readonly SpreadsheetColumn<Line>[] = [
  { id: "item", header: "Item", accessor: (line) => line.item, type: "text" },
  { id: "amount", header: "Amount", accessor: (line) => line.amount, type: "number", formulas: true },
  { id: "code", header: "Code", accessor: (line) => line.code ?? null, readOnly: true },
];

/** Ids 1, 2, 3, … so tests can name transactions. */
export function counterIds(): GridIdGenerator {
  let next = 0;
  return {
    next: (): string => {
      next += 1;
      return `t${next}`;
    },
  };
}

/** A clipboard in memory. */
export class MemoryClipboard implements GridClipboard {
  public text = "";

  /** The text last written. */
  public async readText(): Promise<GridResult<string, GridClipboardError>> {
    return gridOk(this.text);
  }

  /** Keeps the text. */
  public async writeText(text: string): Promise<GridResult<null, GridClipboardError>> {
    this.text = text;
    return gridOk(null);
  }
}

/** Renders a Spreadsheet of the budget lines, served by a fake server in their order; `rows` serves others. */
export function renderSheet(
  overrides: Partial<ServedSpreadsheetProps<Line>> = {},
  platform: GridPlatform = "other",
): RenderResult & { readonly user: UserEvent; readonly warnings: ReturnType<typeof createMemoryGridWarnings> } {
  const warnings = createMemoryGridWarnings();
  const user = userEvent.setup();
  const view = render(
    <ServedSpreadsheet<Line>
      rows={LINES}
      columns={COLUMNS}
      getRowId={(line) => line.id}
      platform={staticGridPlatform(platform)}
      ids={counterIds()}
      warnings={warnings}
      {...overrides}
    />,
  );
  return { ...view, user, warnings };
}

/** The grid. */
export function grid(): HTMLElement {
  return screen.getByRole("grid");
}

/** A cell by its A1 address on the shown sheet, e.g. `B2`. */
export function cell(address: string): HTMLElement {
  const match = /^(?<column>[A-Z])(?<row>\d+)$/u.exec(address);
  const columnIndex = (match?.groups?.["column"] ?? "A").charCodeAt(0) - 65;
  const rowIndex = Number(match?.groups?.["row"] ?? "1") - 1;
  const found = grid().querySelector<HTMLElement>(`[data-row-index="${rowIndex}"][data-column-index="${columnIndex}"]`);
  if (found === null) {
    throw new Error(`No cell ${address}`);
  }
  return found;
}

/** The text a cell shows. */
export function shown(address: string): string {
  return cell(address).textContent ?? "";
}

/** The active cell's id. */
export function activeAddress(): string {
  const id = grid().getAttribute("aria-activedescendant") ?? "";
  const element = document.getElementById(id);
  const row = Number(element?.getAttribute("data-row-index") ?? "-1");
  const column = Number(element?.getAttribute("data-column-index") ?? "-1");
  return `${String.fromCharCode(65 + column)}${row + 1}`;
}

/** The status message. */
export function status(): string {
  return screen.getAllByRole("status").at(0)?.textContent ?? "";
}

/** Fires a copy or cut on the grid, as the browser does for Ctrl/Cmd+C or X, and gives the plain text it put on the clipboard. */
export function copyFromGrid(kind: "copy" | "cut"): { readonly text: string; readonly html: string } {
  const store = new Map<string, string>();
  const clipboardData = {
    setData: (type: string, value: string): void => {
      store.set(type, value);
    },
    getData: (type: string): string => store.get(type) ?? "",
  };
  if (kind === "copy") {
    fireEvent.copy(grid(), { clipboardData });
  } else {
    fireEvent.cut(grid(), { clipboardData });
  }
  return { text: clipboardData.getData("text/plain"), html: clipboardData.getData("text/html") };
}

export { fireEvent, screen, waitFor, within };
