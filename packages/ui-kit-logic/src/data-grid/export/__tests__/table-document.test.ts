import { describe, expect, it } from "vite-plus/test";

import {
  cellForExport,
  createTableDocument,
  DEFAULT_PAGE_SETUP,
  DuplicateIdError,
  EMPTY_CELL,
  MAX_GROUP_DEPTH,
  type DocumentCell,
  type DocumentColumn,
} from "../table-document";

const COLUMN_A: DocumentColumn = { id: "a", header: "A", type: "text", widthHint: 12, formulas: false };
const COLUMN_B: DocumentColumn = { id: "b", header: "B", type: "number", widthHint: null, formulas: false };
const COLUMNS: readonly DocumentColumn[] = [COLUMN_A, COLUMN_B];

const ONE: DocumentCell = { value: { kind: "number", number: 1 }, text: "1" };

describe("createTableDocument", () => {
  it("throws for two columns with one id, and for two data rows with one id", () => {
    expect(() => createTableDocument({ title: "t", columns: [...COLUMNS, COLUMN_A], rows: [] })).toThrow(DuplicateIdError);
    const duplicateRows = (): void => {
      createTableDocument({
        title: "t",
        columns: COLUMNS,
        rows: [
          { kind: "data", id: "r", depth: 0, cells: [] },
          { kind: "data", id: "r", depth: 0, cells: [] },
        ],
      });
    };
    expect(duplicateRows).toThrow('Two rows share the id "r"');
    try {
      duplicateRows();
    } catch (error) {
      expect(error).toBeInstanceOf(DuplicateIdError);
      expect(error).toMatchObject({ kind: "row", id: "r", name: "DuplicateIdError" });
    }
  });

  it("fits every row's cells to the columns and says so", () => {
    const { document, warnings } = createTableDocument({
      title: "t",
      columns: COLUMNS,
      rows: [
        { kind: "data", id: "r1", depth: 0, cells: [ONE] },
        { kind: "group", label: "g", depth: 0, cells: [ONE, ONE, ONE] },
        { kind: "subtotal", label: "s", depth: 0, cells: [ONE, ONE] },
      ],
      totals: { label: "Total", cells: [] },
    });
    expect(document.rows.map((row) => row.cells)).toEqual([
      [ONE, EMPTY_CELL],
      [ONE, ONE],
      [ONE, ONE],
    ]);
    expect(document.totals).toEqual({ label: "Total", cells: [EMPTY_CELL, EMPTY_CELL] });
    expect(warnings).toEqual([expect.objectContaining({ code: "cells-fitted" })]);
  });

  it("clamps depths, clears unusable width hints and keeps the page defaults", () => {
    const { document, warnings } = createTableDocument({
      title: "t",
      columns: [
        { ...COLUMN_A, widthHint: -3 },
        { ...COLUMN_B, widthHint: Number.NaN },
      ],
      rows: [
        { kind: "data", id: "r1", depth: -2, cells: [ONE, ONE] },
        { kind: "data", id: "r2", depth: 99, cells: [ONE, ONE] },
        { kind: "data", id: "r3", depth: Number.NaN, cells: [ONE, ONE] },
        { kind: "data", id: "r4", depth: 2.7, cells: [ONE, ONE] },
      ],
    });
    expect(document.rows.map((row) => row.depth)).toEqual([0, MAX_GROUP_DEPTH, 0, 2]);
    expect(document.columns.map((column) => column.widthHint)).toEqual([null, null]);
    expect(document.page).toEqual(DEFAULT_PAGE_SETUP);
    expect(document.totals).toBeNull();
    expect(warnings).toEqual([]);
  });

  it("drops header-group rows that do not span the columns", () => {
    const { document, warnings } = createTableDocument({
      title: "t",
      columns: COLUMNS,
      headerGroups: [
        [{ label: "All", span: 2 }],
        [{ label: "Half", span: 1 }],
        [
          { label: "Bad", span: 1.5 },
          { label: "", span: 0.5 },
        ],
      ],
      rows: [],
    });
    expect(document.headerGroups).toEqual([[{ label: "All", span: 2 }]]);
    expect(warnings).toEqual([expect.objectContaining({ code: "header-group-dropped" })]);
  });

  it("uses the default page setup, with a warning, when the given one is out of range", () => {
    const { document, warnings } = createTableDocument({ title: "t", columns: COLUMNS, rows: [], page: { marginPt: 1000 } });
    expect(document.page).toEqual(DEFAULT_PAGE_SETUP);
    expect(warnings).toEqual([expect.objectContaining({ code: "page-setup-invalid" })]);
    const landscape = createTableDocument({ title: "t", columns: COLUMNS, rows: [], page: { orientation: "landscape" } });
    expect(landscape.document.page.orientation).toBe("landscape");
  });
});

describe("cellForExport", () => {
  it("gives the typed value when raw, and the text as text when formatted", () => {
    const cell: DocumentCell = { value: { kind: "number", number: 5 }, text: "RM 5.00" };
    expect(cellForExport(cell, "raw")).toEqual({ kind: "number", number: 5 });
    expect(cellForExport(cell, "formatted")).toEqual({ kind: "text", text: "RM 5.00" });
    expect(cellForExport(EMPTY_CELL, "formatted")).toEqual({ kind: "empty" });
  });
});
