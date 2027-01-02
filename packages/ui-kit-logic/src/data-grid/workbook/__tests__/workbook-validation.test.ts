import { describe, expect, it, vi } from "vite-plus/test";

import { extendGridSelection, gridCellAt, selectGridCell } from "../../selection/cell-selection";
import { createGridSelectionLayout } from "../../selection/selection-layout";
import { previewGridPaste } from "../../transactions/clipboard";
import { createSpreadsheetWorkbook } from "../workbook";
import { workbookColumn } from "../workbook-column";
import {
  checkWorkbookCell,
  workbookEditCheck,
  workbookMultiEdit,
  workbookPasteValidator,
  workbookReadOnlyColumnOf,
  workbookValidationInput,
  workbookWritableBlock,
  type SpreadsheetCellValidator,
  type WorkbookRefusalWords,
} from "../workbook-validation";

const book = createSpreadsheetWorkbook({
  formulas: true,
  sheets: [
    {
      id: "s",
      name: "S",
      columns: [
        workbookColumn("item", { type: "text" }),
        workbookColumn("amount", { label: "Amount", type: "number", formulas: true }),
        workbookColumn("code", { readOnly: true }),
      ],
      rows: [
        { rowId: "r1", values: [{ columnId: "amount", value: 1 }] },
        { rowId: "r2", values: [{ columnId: "amount", value: 2 }] },
        { rowId: "r3", values: [] },
      ],
    },
  ],
});
const layout = createGridSelectionLayout({ rowIds: ["r1", "r2", "r3"], columnIds: ["item", "amount", "code"] });
const words: WorkbookRefusalWords = (code, column) => `${column.label}: ${code}`;
const positive: SpreadsheetCellValidator = {
  validate: ({ value }) => (value !== null && Number(value) < 0 ? { ok: false, message: "No negatives" } : { ok: true }),
};

describe("checking one cell", () => {
  it("reads the text through the column, then the consumer's rule", () => {
    expect(checkWorkbookCell(book, "s", { rowId: "r1", columnId: "amount" }, "5", words, positive)).toEqual({
      ok: true,
      value: 5,
    });
    expect(checkWorkbookCell(book, "s", { rowId: "r1", columnId: "amount" }, "x", words)).toEqual({
      ok: false,
      reason: "invalid",
      message: "Amount: not-a-number",
    });
    expect(checkWorkbookCell(book, "s", { rowId: "r1", columnId: "amount" }, "-1", words, positive)).toEqual({
      ok: false,
      reason: "invalid",
      message: "No negatives",
    });
    expect(checkWorkbookCell(book, "s", { rowId: "r1", columnId: "code" }, "A", words)).toEqual({
      ok: false,
      reason: "readonly",
      message: "code: read-only",
    });
    expect(checkWorkbookCell(book, "s", { rowId: "r1", columnId: "ghost" }, "A", words)).toEqual({
      ok: false,
      reason: "readonly",
      message: "",
    });
    expect(checkWorkbookCell(book, "s", { rowId: "r1", columnId: "item" }, "A", words, {})).toEqual({ ok: true, value: "A" });
  });
});

describe("the edit check", () => {
  it("is valid, invalid, or asks the server for the columns it names", () => {
    const remote: SpreadsheetCellValidator = { validateAsync: vi.fn(), asyncColumns: ["item"] };
    expect(workbookEditCheck(book, "s", { rowId: "r1", columnId: "amount" }, words)("3")).toEqual({ kind: "valid", value: 3 });
    expect(workbookEditCheck(book, "s", { rowId: "r1", columnId: "amount" }, words)("x")).toEqual({
      kind: "invalid",
      message: "Amount: not-a-number",
    });
    expect(workbookEditCheck(book, "s", { rowId: "r1", columnId: "item" }, words, remote)("A")).toEqual({ kind: "async" });
    expect(workbookEditCheck(book, "s", { rowId: "r1", columnId: "amount" }, words, remote)("3")).toEqual({
      kind: "valid",
      value: 3,
    });
    expect(workbookEditCheck(book, "s", { rowId: "r1", columnId: "item" }, words, { validateAsync: vi.fn() })("A")).toEqual({
      kind: "valid",
      value: "A",
    });
  });
});

describe("the paste validator", () => {
  it("checks every pasted cell, and moves formulas copied from this workbook", () => {
    const plain = workbookPasteValidator(book, "s", layout, words, positive);
    expect(plain.parse({ rowId: "r2", columnId: "amount", text: "=B1" })).toEqual({ ok: true, value: "=B1" });
    const copied = workbookPasteValidator(book, "s", layout, words, undefined, {
      rowIndex: 0,
      columnIndex: 1,
      height: 1,
      width: 1,
      target: { top: 1, left: 1 },
    });
    expect(copied.parse({ rowId: "r2", columnId: "amount", text: "=B1*2" })).toEqual({ ok: true, value: "=B2*2" });
    expect(copied.parse({ rowId: "r3", columnId: "amount", text: "=B1*2" })).toEqual({ ok: true, value: "=B3*2" });
    expect(copied.parse({ rowId: "r3", columnId: "amount", text: "7" })).toEqual({ ok: true, value: 7 });
    const preview = previewGridPaste({
      grid: [["-4"], ["x"]],
      layout,
      target: { top: 0, bottom: 0, left: 1, right: 1 },
      value: (rowId, columnId) => book.value("s", rowId, columnId),
      validator: plain,
    });
    expect(preview).toMatchObject({ ok: true, failures: [{ message: "No negatives" }, { message: "Amount: not-a-number" }] });
  });
});

describe("entering one draft into every selected cell", () => {
  const anchor = gridCellAt(layout, 0, 1);
  const focus = gridCellAt(layout, 2, 1);
  if (anchor === null || focus === null) {
    throw new Error("no such cell");
  }
  const selection = extendGridSelection(selectGridCell(anchor), layout, focus);

  it("writes every cell as one command, moving a formula with each", () => {
    expect(workbookMultiEdit(book, "s", selection, layout, "9", words)).toEqual({
      ok: true,
      command: {
        type: "set-cells",
        cells: [
          { rowId: "r1", columnId: "amount", value: 9 },
          { rowId: "r2", columnId: "amount", value: 9 },
          { rowId: "r3", columnId: "amount", value: 9 },
        ],
      },
    });
    expect(workbookMultiEdit(book, "s", selection, layout, "=A1", words)).toMatchObject({
      command: { cells: [{ value: "=A1" }, { value: "=A2" }, { value: "=A3" }] },
    });
  });

  it("writes nothing when a cell refuses the draft", () => {
    expect(workbookMultiEdit(book, "s", selection, layout, "-1", words, positive)).toEqual({
      ok: false,
      failures: [
        { rowId: "r1", columnId: "amount", message: "No negatives" },
        { rowId: "r2", columnId: "amount", message: "No negatives" },
        { rowId: "r3", columnId: "amount", message: "No negatives" },
      ],
    });
  });
});

describe("the read-only guards", () => {
  it("leaves read-only and unknown columns out of a block to clear", () => {
    expect(workbookWritableBlock(book, "s", { rowIds: ["r1"], columnIds: ["item", "code", "ghost", "amount"] })).toEqual({
      rowIds: ["r1"],
      columnIds: ["item", "amount"],
    });
  });

  it("names the first read-only column a command writes to", () => {
    const cells = [
      { rowId: "r1", columnId: "item", value: 1 },
      { rowId: "r1", columnId: "code", value: 1 },
    ];
    expect(workbookReadOnlyColumnOf(book, "s", { type: "set-cells", cells })?.id).toBe("code");
    expect(workbookReadOnlyColumnOf(book, "s", { type: "paste-cells", cells: cells.slice(0, 1) })).toBeNull();
    expect(workbookReadOnlyColumnOf(book, "s", { type: "clear-cells", cells: [{ rowId: "r1", columnId: "ghost" }] })).toBeNull();
    const block = { rowIds: ["r1"], columnIds: ["code"] };
    expect(
      workbookReadOnlyColumnOf(book, "s", { type: "fill-range", direction: "down", mode: "copy", source: block, target: block })
        ?.id,
    ).toBe("code");
    expect(workbookReadOnlyColumnOf(book, "s", { type: "delete-rows", rowIds: ["r1"] })).toBeNull();
  });
});

describe("the input of the asynchronous rule", () => {
  it("carries the value the column makes of the draft, or null", () => {
    expect(workbookValidationInput(book, "s", { rowId: "r1", columnId: "amount" }, "4")).toEqual({
      sheetId: "s",
      rowId: "r1",
      columnId: "amount",
      text: "4",
      value: 4,
    });
    expect(workbookValidationInput(book, "s", { rowId: "r1", columnId: "amount" }, "x").value).toBeNull();
    expect(workbookValidationInput(book, "s", { rowId: "r1", columnId: "ghost" }, "x").value).toBeNull();
  });
});
