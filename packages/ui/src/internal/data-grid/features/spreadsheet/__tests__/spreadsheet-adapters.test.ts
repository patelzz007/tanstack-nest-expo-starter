import { describe, expect, it } from "vite-plus/test";

import { spreadsheetFormat, withNegativeStyle } from "../spreadsheet-formats";
import { gridKeyInputOf, spreadsheetEditorKey } from "../spreadsheet-keyboard";
import { DEFAULT_SPREADSHEET_LABELS, resolveSpreadsheetLabels } from "../spreadsheet-labels";
import { orderSpreadsheetColumns, spreadsheetPinnedCounts, type SpreadsheetColumn } from "../spreadsheet-model";
import { spreadsheetEdgeScroll, spreadsheetPointerTarget, spreadsheetSelectMode } from "../spreadsheet-pointer";
import { spreadsheetRowRange } from "../use-spreadsheet-virtualizer";

const KEY = { key: "a", code: "KeyA", shiftKey: false, ctrlKey: false, metaKey: false, altKey: false };

describe("the keyboard adapter", () => {
  it("reads a key press as the domain's input", () => {
    expect(gridKeyInputOf({ ...KEY, shiftKey: true })).toEqual({ ...KEY, shiftKey: true });
  });

  it("reads the editor's keys on Windows and Linux", () => {
    expect(spreadsheetEditorKey({ ...KEY, key: "Escape" }, "other")).toEqual({ kind: "cancel" });
    expect(spreadsheetEditorKey({ ...KEY, key: "Enter", ctrlKey: true }, "other")).toEqual({ kind: "commit-all" });
    expect(spreadsheetEditorKey({ ...KEY, key: "Enter", metaKey: true }, "other")).toEqual({ kind: "commit", move: "next-row" });
    expect(spreadsheetEditorKey({ ...KEY, key: "Enter", shiftKey: true }, "other")).toEqual({
      kind: "commit",
      move: "previous-row",
    });
    expect(spreadsheetEditorKey({ ...KEY, key: "Tab" }, "other")).toEqual({ kind: "commit", move: "next-column" });
    expect(spreadsheetEditorKey({ ...KEY, key: "Tab", shiftKey: true }, "other")).toEqual({
      kind: "commit",
      move: "previous-column",
    });
    expect(spreadsheetEditorKey(KEY, "other")).toBeNull();
  });

  it("reads Cmd+Return on macOS", () => {
    expect(spreadsheetEditorKey({ ...KEY, key: "Enter", metaKey: true }, "mac")).toEqual({ kind: "commit-all" });
    expect(spreadsheetEditorKey({ ...KEY, key: "Enter", ctrlKey: true }, "mac")).toEqual({ kind: "commit", move: "next-row" });
  });
});

describe("the pointer adapter", () => {
  /** An element with the grid's data attributes. */
  function part(name: string, attributes: Record<string, string> = {}): HTMLElement {
    const element = document.createElement("div");
    element.setAttribute("data-spreadsheet-part", name);
    for (const [key, value] of Object.entries(attributes)) element.setAttribute(key, value);
    const child = document.createElement("span");
    element.append(child);
    return child;
  }

  it("names what a pointer is over", () => {
    expect(spreadsheetPointerTarget(part("cell", { "data-row-index": "2", "data-column-index": "1" }))).toEqual({
      kind: "cell",
      rowIndex: 2,
      columnIndex: 1,
    });
    expect(spreadsheetPointerTarget(part("row-header", { "data-row-index": "3" }))).toEqual({ kind: "row-header", rowIndex: 3 });
    expect(spreadsheetPointerTarget(part("column-header"))).toEqual({ kind: "column-header", columnIndex: Number.NaN });
    expect(spreadsheetPointerTarget(part("corner"))).toEqual({ kind: "corner" });
    expect(spreadsheetPointerTarget(part("fill-handle"))).toEqual({ kind: "fill-handle" });
    expect(spreadsheetPointerTarget(part("editor"))).toEqual({ kind: "editor" });
    expect(spreadsheetPointerTarget(part("other"))).toBeNull();
    expect(spreadsheetPointerTarget(document.createElement("p"))).toBeNull();
    expect(spreadsheetPointerTarget(null)).toBeNull();
  });

  it("selects by the platform's modifier", () => {
    const plain = { shiftKey: false, ctrlKey: false, metaKey: false };
    expect(spreadsheetSelectMode({ ...plain, shiftKey: true }, "mac")).toBe("extend");
    expect(spreadsheetSelectMode({ ...plain, metaKey: true }, "mac")).toBe("add");
    expect(spreadsheetSelectMode({ ...plain, ctrlKey: true }, "mac")).toBe("replace");
    expect(spreadsheetSelectMode({ ...plain, ctrlKey: true }, "other")).toBe("add");
    expect(spreadsheetSelectMode(plain, "other")).toBe("replace");
  });

  it("scrolls near the edges only, and not at all in a tiny grid", () => {
    expect(spreadsheetEdgeScroll(5, 0, 400)).toBe(-16);
    expect(spreadsheetEdgeScroll(395, 0, 400)).toBe(16);
    expect(spreadsheetEdgeScroll(200, 0, 400)).toBe(0);
    expect(spreadsheetEdgeScroll(5, 0, 40)).toBe(0);
  });
});

describe("the model, formats and labels", () => {
  it("orders pinned columns first and last and counts them", () => {
    const columns: SpreadsheetColumn<string>[] = [
      { id: "b", header: "B", accessor: () => null, pin: "end" },
      { id: "a", header: "A", accessor: () => null },
    ];
    expect(orderSpreadsheetColumns(columns).map((column) => column.id)).toEqual(["a", "b"]);
    expect(spreadsheetPinnedCounts(columns)).toEqual({ start: 0, end: 1 });
  });

  it("builds the menu's formats and negative styles", () => {
    expect(spreadsheetFormat("general", "USD")).toBeNull();
    expect(spreadsheetFormat("currency", "nope")).toMatchObject({ type: "currency", currency: "USD" });
    expect(withNegativeStyle(null, "parentheses")).toMatchObject({ type: "number", negative: "parentheses" });
    expect(withNegativeStyle(spreadsheetFormat("percent", "USD"), "tone")).toMatchObject({ type: "number", negative: "tone" });
    expect(withNegativeStyle(spreadsheetFormat("number", "USD"), "tone")).toMatchObject({ type: "number", negative: "tone" });
  });

  it("keeps the defaults under the consumer's words, and words every refusal and reason", () => {
    expect(resolveSpreadsheetLabels(undefined)).toEqual(DEFAULT_SPREADSHEET_LABELS);
    expect(resolveSpreadsheetLabels({ grid: "X" }).undo).toBe("Undo");
    const labels = DEFAULT_SPREADSHEET_LABELS;
    expect(labels.pasteChanges(1)).toBe("1 cell will change.");
    expect(labels.sheetActions("Plan")).toBe("Actions for Plan");
    expect(labels.multiEditRefused([])).toBe("0 cells refused the value: ");
    expect(labels.errorReason("cycle")).toBe("The formula depends on its own cell.");
  });
});

describe("the row window", () => {
  it("adds the active row to the window when it falls outside it", () => {
    const range = { startIndex: 0, endIndex: 2, overscan: 0, count: 100 };
    expect(spreadsheetRowRange(range, null)).toEqual([0, 1, 2]);
    expect(spreadsheetRowRange(range, 1)).toEqual([0, 1, 2]);
    expect(spreadsheetRowRange(range, 50)).toEqual([0, 1, 2, 50]);
    expect(spreadsheetRowRange(range, 500)).toEqual([0, 1, 2]);
  });
});
