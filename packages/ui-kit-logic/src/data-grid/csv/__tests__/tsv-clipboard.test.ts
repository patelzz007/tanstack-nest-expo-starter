import { describe, expect, it } from "vite-plus/test";

import {
  createTsvClipboardLimits,
  DEFAULT_TSV_CLIPBOARD_LIMITS,
  parseTsvClipboard,
  TSV_CLIPBOARD_DEFAULT_MAX_CELLS,
  writeTsvClipboard,
  type TsvClipboardLimits,
} from "../tsv-clipboard";

/** Paste limits for a test; an invalid input fails the test. */
function limitsOf(input: Parameters<typeof createTsvClipboardLimits>[0]): TsvClipboardLimits {
  const result = createTsvClipboardLimits(input);
  if (!result.success) throw result.error;
  return result.limits;
}

describe("pasting clipboard text", () => {
  it("reads Excel's TSV: CRLF rows, a final CRLF, quoted multi-line cells and doubled quotes", () => {
    // What Excel for Windows puts on the clipboard for a 3 × 2 range.
    const excel = 'Name\tNotes\r\nAda\t"Line 1\nLine 2"\r\nBob\t"Say ""hi"""\r\n';
    expect(parseTsvClipboard(excel)).toEqual({
      cells: [
        ["Name", "Notes"],
        ["Ada", "Line 1\nLine 2"],
        ["Bob", 'Say "hi"'],
      ],
      rowCount: 3,
      columnCount: 2,
      issues: [],
      stop: { kind: "complete" },
    });
  });

  it("reads a quoted cell with a tab inside, as Excel writes it", () => {
    expect(parseTsvClipboard('"a\tb"\tc\r\n').cells).toEqual([["a\tb", "c"]]);
  });

  it("reads Google Sheets' TSV: no final line ending, LF inside quoted cells", () => {
    const sheets = 'Item\tQty\r\n"Widget\nlarge"\t3\r\nGadget\t';
    expect(parseTsvClipboard(sheets).cells).toEqual([
      ["Item", "Qty"],
      ["Widget\nlarge", "3"],
      ["Gadget", ""],
    ]);
  });

  it("reads LF-only and CR-only rows, as other platforms copy them", () => {
    expect(parseTsvClipboard("a\tb\nc\td\n").cells).toEqual([
      ["a", "b"],
      ["c", "d"],
    ]);
    expect(parseTsvClipboard("a\rb\r").cells).toEqual([["a"], ["b"]]);
  });

  it("reads plain text as one column, one cell per line", () => {
    expect(parseTsvClipboard("first line\nsecond, with a comma").cells).toEqual([["first line"], ["second, with a comma"]]);
  });

  it("keeps text with stray quotes as written", () => {
    const grid = parseTsvClipboard('"Hello," she said\t5" disk');
    expect(grid.cells).toEqual([['"Hello," she said', '5" disk']]);
    expect(grid.issues).toEqual([{ kind: "invalid-quote", row: 1, record: 1, column: 0 }]);
  });

  it("pads a ragged paste into a rectangle, without reporting the ragged rows", () => {
    const grid = parseTsvClipboard("a\nb\tc\td\ne\tf");
    expect(grid.cells).toEqual([
      ["a", "", ""],
      ["b", "c", "d"],
      ["e", "f", ""],
    ]);
    expect(grid.columnCount).toBe(3);
    expect(grid.issues).toEqual([]);
  });

  it("reads one copied empty cell as one cell, and an empty clipboard as none", () => {
    expect(parseTsvClipboard("\r\n").cells).toEqual([[""]]);
    expect(parseTsvClipboard("")).toMatchObject({ cells: [], rowCount: 0, columnCount: 0 });
  });

  it("keeps blank lines in the middle as empty rows", () => {
    expect(parseTsvClipboard("a\r\n\r\nb\r\n").cells).toEqual([["a"], [""], ["b"]]);
  });

  it("stops at the row and byte limits", () => {
    expect(parseTsvClipboard("a\nb\nc", limitsOf({ maxRows: 2 })).stop).toEqual({ kind: "row-limit", limit: 2 });
    expect(parseTsvClipboard("abc\ndef", limitsOf({ maxBytes: 4 })).stop).toEqual({ kind: "byte-limit", limit: 4 });
  });

  it("stops at the cell limit, padding included", () => {
    const grid = parseTsvClipboard("a\tb\tc\nd\ne\nf", limitsOf({ maxCells: 7 }));
    expect(grid.rowCount).toBe(2);
    expect(grid.stop).toEqual({ kind: "cell-limit", limit: 7 });
    expect(parseTsvClipboard("a\tb", limitsOf({ maxCells: 1 })).cells).toEqual([]);
  });

  it("refuses invalid limits as an error value", () => {
    expect(createTsvClipboardLimits({ maxCells: 0 }).success).toBe(false);
    expect(createTsvClipboardLimits().success).toBe(true);
    expect(DEFAULT_TSV_CLIPBOARD_LIMITS.maxCells).toBe(TSV_CLIPBOARD_DEFAULT_MAX_CELLS);
  });
});

describe("copying as clipboard text", () => {
  it("writes TSV as Excel does: tabs, CRLF after every row, quotes only where needed", () => {
    expect(
      writeTsvClipboard([
        ["Name", "Notes"],
        ["Ada", "Line 1\nLine 2"],
        ["Bob", 'Say "hi"'],
        [-5, null],
      ]),
    ).toBe('Name\tNotes\r\nAda\t"Line 1\nLine 2"\r\nBob\t"Say ""hi"""\r\n-5\t\r\n');
  });

  it("keeps commas unquoted and quotes tabs", () => {
    expect(writeTsvClipboard([["a,b", "c\td"]])).toBe('a,b\t"c\td"\r\n');
  });

  it("leaves formulas as formulas by default, and guards them when asked", () => {
    expect(writeTsvClipboard([["=SUM(A1:A2)", "-5"]])).toBe("=SUM(A1:A2)\t-5\r\n");
    expect(writeTsvClipboard([["=SUM(A1:A2)", "-5"]], "escape")).toBe("'=SUM(A1:A2)\t-5\r\n");
  });

  it("reads back what it writes", () => {
    const grid = [
      ["a", "b\nc"],
      ["", 'd"e'],
    ];
    expect(parseTsvClipboard(writeTsvClipboard(grid)).cells).toEqual(grid);
    expect(writeTsvClipboard([])).toBe("");
  });
});
