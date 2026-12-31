import { describe, expect, it } from "vite-plus/test";

import { drawableText, layoutTextPages, tableDocumentToPdfLayout } from "../pdf-layout";
import { createTableDocument, EMPTY_CELL, type DocumentCell, type DocumentRow, type TableDocument } from "../table-document";

const FORMULA: DocumentCell = {
  value: { kind: "formula", formula: "A1*2", result: { kind: "number", number: 4 } },
  text: "4.00",
};
const NUMBER: DocumentCell = { value: { kind: "number", number: 7 }, text: "7.00" };

/** A document with a header group, a group, a nested data row, a subtotal and totals. */
function groupedDocument(): TableDocument {
  return createTableDocument({
    title: "Report\u0007",
    columns: [
      { id: "name", header: "Name", type: "text", widthHint: 20, formulas: false },
      { id: "value", header: "Value", type: "number", widthHint: null, formulas: true },
      { id: "at", header: "At", type: "date", widthHint: null, formulas: false },
    ],
    headerGroups: [
      [
        { label: "Who", span: 1 },
        { label: "What", span: 2 },
      ],
    ],
    rows: [
      { kind: "group", label: "Group A", depth: 0, cells: [] },
      { kind: "data", id: "r1", depth: 1, cells: [{ value: { kind: "text", text: "tab\there" }, text: "tab\there" }, FORMULA] },
      { kind: "data", id: "r2", depth: 1, cells: [] },
      { kind: "subtotal", label: "Subtotal", depth: 0, cells: [{ value: { kind: "empty" }, text: "" }, NUMBER] },
    ],
    totals: { label: "Total", cells: [{ value: { kind: "empty" }, text: "" }, NUMBER] },
  }).document;
}

describe("tableDocumentToPdfLayout", () => {
  it("lays out the header rows, indented groups, aligned values and the totals foot", () => {
    const layout = tableDocumentToPdfLayout(groupedDocument(), { values: "formatted", formulas: "values" });
    expect(layout.title).toBe("Report");
    expect(layout.head).toEqual([
      [
        { text: "Who", span: 1, align: "center" },
        { text: "What", span: 2, align: "center" },
      ],
      [
        { text: "Name", span: 1, align: "left" },
        { text: "Value", span: 1, align: "right" },
        { text: "At", span: 1, align: "right" },
      ],
    ]);
    expect(layout.body.at(0)).toEqual({ style: "group", depth: 0, cells: [{ text: "Group A", span: 3, align: "left" }] });
    expect(layout.body.at(1)?.cells.map((cell) => cell.text)).toEqual(["  tab here", "4.00", ""]);
    expect(layout.body.at(2)?.cells.map((cell) => cell.text)).toEqual(["  ", "", ""]);
    expect(layout.body.at(3)?.cells.map((cell) => cell.text)).toEqual(["Subtotal", "7.00", ""]);
    expect(layout.foot?.map((cell) => cell.text)).toEqual(["Total", "7.00", ""]);
    expect(layout.columnWidths).toEqual([20, null, null]);
  });

  it("writes raw values and kept formulas as their text", () => {
    const layout = tableDocumentToPdfLayout(groupedDocument(), { values: "raw", formulas: "keep" });
    expect(layout.body.at(1)?.cells.at(1)?.text).toBe("=A1*2");
    const values = tableDocumentToPdfLayout(groupedDocument(), { values: "raw", formulas: "values" });
    expect(values.body.at(1)?.cells.at(1)?.text).toBe("4");
  });

  it("has no foot without totals, and a data row without cells stays empty", () => {
    const { document } = createTableDocument({
      title: "",
      columns: [],
      rows: [
        { kind: "data", id: "r", depth: 2, cells: [] },
        { kind: "group", label: "g", depth: 0, cells: [] },
      ],
    });
    const layout = tableDocumentToPdfLayout(document, { values: "raw", formulas: "values" });
    expect(layout.foot).toBeNull();
    expect(layout.body.at(0)?.cells).toEqual([]);
    expect(layout.body.at(1)?.cells).toEqual([{ text: "g", span: 1, align: "left" }]);
  });
});

describe("drawableText", () => {
  it("keeps line feeds, turns tabs into spaces and drops other control characters", () => {
    expect(drawableText("a\r\nb\rc\td\u0000e\u0085f\u007Fg")).toBe("a\nb\nc defg");
    expect(drawableText("中文 😀")).toBe("中文 😀");
  });
});

describe("layoutTextPages", () => {
  it("repeats the title and header on every page of 40 lines, and joins cells with bars", () => {
    const { document } = createTableDocument({
      title: "T",
      columns: [
        { id: "a", header: "A", type: "text", widthHint: null, formulas: false },
        { id: "b", header: "B", type: "text", widthHint: null, formulas: false },
      ],
      rows: Array.from({ length: 50 }, (_unused: undefined, index: number): DocumentRow => {
        const text = `line\n${String(index)}`;
        return { kind: "data", id: String(index), depth: 0, cells: [{ value: { kind: "text", text }, text }, EMPTY_CELL] };
      }),
      totals: { label: "Total", cells: [] },
    });
    const pages = layoutTextPages(tableDocumentToPdfLayout(document, { values: "formatted", formulas: "values" }));
    expect(pages).toHaveLength(2);
    expect(pages.at(0)?.title).toBe("T");
    expect(pages.at(0)?.lines.at(0)).toBe("A | B");
    expect(pages.at(0)?.lines.at(1)).toBe("line 0 | ");
    expect(pages.at(0)?.lines).toHaveLength(40);
    expect(pages.at(1)?.lines.at(0)).toBe("A | B");
    expect(pages.at(1)?.lines.at(-1)).toBe("Total");
  });

  it("writes one page for an empty table", () => {
    const { document } = createTableDocument({ title: "Empty", columns: [], rows: [] });
    expect(layoutTextPages(tableDocumentToPdfLayout(document, { values: "raw", formulas: "values" }))).toEqual([
      { title: "Empty", lines: [""] },
    ]);
  });
});
