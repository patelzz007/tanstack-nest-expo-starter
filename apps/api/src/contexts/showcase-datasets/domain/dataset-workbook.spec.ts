import {
  cellInputOf,
  cellValueOf,
  DatasetWorkbook,
  sheetDataset,
  sheetRowOf,
  type WorkbookDefinition,
} from "./dataset-workbook.js";

/** A quote: one sheet of two rows and three columns, a formula among the cells, and a second sheet of one cell. */
function quote(): WorkbookDefinition {
  return {
    sheets: [
      { id: "quote", name: "Quote", rowIds: ["q-1", "q-2"], columnIds: ["item", "quantity", "total"] },
      { id: "notes", name: "Notes", rowIds: ["n-1"], columnIds: ["text"] },
    ],
    cells: [
      { cell: { sheetId: "quote", rowId: "q-1", columnId: "item" }, input: { kind: "text", value: "Laptops" } },
      { cell: { sheetId: "quote", rowId: "q-1", columnId: "quantity" }, input: { kind: "number", value: 4 } },
      { cell: { sheetId: "quote", rowId: "q-1", columnId: "total" }, input: { kind: "formula", text: "=B1*2" } },
      { cell: { sheetId: "quote", rowId: "q-2", columnId: "item" }, input: { kind: "boolean", value: true } },
      { cell: { sheetId: "notes", rowId: "n-1", columnId: "text" }, input: { kind: "empty" } },
    ],
    names: [{ name: "Rate", sheetId: "quote", reference: "B1" }],
    checks: [],
  };
}

describe("a dataset's workbook", () => {
  it("reads a sheet as rows in its order, each cell as typed, a formula as its text and a missing cell as empty", () => {
    const workbook = new DatasetWorkbook(quote());

    expect(workbook.rows("quote")).toEqual([
      { id: "q-1", item: "Laptops", quantity: 4, total: "=B1*2" },
      { id: "q-2", item: true, quantity: null, total: null },
    ]);
    expect(workbook.rows("notes")).toEqual([{ id: "n-1", text: null }]);
    expect(workbook.rows("gone")).toBeNull();
    expect(workbook.sheet("notes")?.name).toBe("Notes");
  });

  it("sets cells of a sheet, a text that starts with = as a formula, and counts only those that changed", () => {
    const workbook = new DatasetWorkbook(quote());

    expect(
      workbook.change("quote", [
        { rowId: "q-2", columnId: "total", value: "=B2*2" },
        { rowId: "q-1", columnId: "quantity", value: 4 },
        { rowId: "q-1", columnId: "item", value: null },
        { rowId: "q-2", columnId: "quantity", value: "many" },
      ]),
    ).toEqual({ kind: "applied", changed: 3 });
    expect(workbook.rows("quote")).toEqual([
      { id: "q-1", item: null, quantity: 4, total: "=B1*2" },
      { id: "q-2", item: true, quantity: "many", total: "=B2*2" },
    ]);
  });

  it("refuses a save with a cell off the sheet, changing nothing, and a save of a missing sheet", () => {
    const workbook = new DatasetWorkbook(quote());

    expect(
      workbook.change("quote", [
        { rowId: "q-1", columnId: "quantity", value: 9 },
        { rowId: "q-9", columnId: "quantity", value: 1 },
        { rowId: "q-1", columnId: "colour", value: "red" },
      ]),
    ).toEqual({ kind: "rejected", issue: 'The sheet has no cell in row "q-9", column "quantity"' });
    expect(workbook.change("quote", [{ rowId: "q-1", columnId: "colour", value: "red" }])).toEqual({
      kind: "rejected",
      issue: 'The sheet has no cell in row "q-1", column "colour"',
    });
    expect(workbook.rows("quote")?.at(0)).toMatchObject({ quantity: 4 });
    expect(workbook.change("gone", [])).toEqual({ kind: "missing" });
  });

  it("describes itself with every cell as it is now, the names and checks passed on", () => {
    const workbook = new DatasetWorkbook(quote());
    workbook.change("notes", [{ rowId: "n-1", columnId: "text", value: "Call back" }]);

    expect(workbook.toJson()).toEqual({
      ...quote(),
      cells: quote().cells.map((edit) =>
        edit.cell.sheetId === "notes" ? { ...edit, input: { kind: "text", value: "Call back" } } : edit,
      ),
    });
  });

  it("reads an input as a row's value and a typed value as an input", () => {
    expect(cellValueOf({ kind: "empty" })).toBeNull();
    expect(cellValueOf({ kind: "formula", text: "=1" })).toBe("=1");
    expect(cellValueOf({ kind: "boolean", value: false })).toBe(false);
    expect(cellInputOf(null)).toEqual({ kind: "empty" });
    expect(cellInputOf(2)).toEqual({ kind: "number", value: 2 });
    expect(cellInputOf("=A1")).toEqual({ kind: "formula", text: "=A1" });
    expect(cellInputOf("x")).toEqual({ kind: "text", value: "x" });
    expect(cellInputOf(true)).toEqual({ kind: "boolean", value: true });
  });

  it("makes a sheet's rows a dataset of their own, kept in the sheet's order by each row's place", () => {
    const dataset = sheetDataset("quote-lines", "quote", [
      { id: "q-9", item: "x" },
      { id: "q-1", item: "y" },
    ]);
    expect(dataset.id).toBe("quote-lines-quote");
    expect(dataset.orderField).toBe("sheetPosition");
    expect(dataset.rows()).toEqual([
      { id: "q-9", item: "x", sheetPosition: 0 },
      { id: "q-1", item: "y", sheetPosition: 1 },
    ]);
    expect(dataset.rows().map(sheetRowOf)).toEqual([
      { id: "q-9", item: "x" },
      { id: "q-1", item: "y" },
    ]);
  });
});
