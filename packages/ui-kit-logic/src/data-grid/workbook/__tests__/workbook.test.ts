import { describe, expect, it, vi } from "vite-plus/test";

import { ColumnFormatSchema, type FormatContext } from "../../format/column-format";
import type { GridTransaction } from "../../transactions/commands";
import { gridApplied, gridConflict, gridRejected } from "../../types/grid-command";
import {
  createSpreadsheetWorkbook,
  workbookCellAddress,
  workbookRangeAddress,
  type SpreadsheetWorkbook,
  type SpreadsheetSheetInput,
} from "../workbook";
import { workbookColumn } from "../workbook-column";

const CONTEXT: FormatContext = { locale: "en-MY", timeZone: "Asia/Kuala_Lumpur", nowMs: null };

const BUDGET: SpreadsheetSheetInput = {
  id: "budget",
  name: "Budget",
  columns: [
    workbookColumn("item", { label: "Item", type: "text" }),
    workbookColumn("amount", { label: "Amount", type: "number", formulas: true }),
  ],
  rows: [
    {
      rowId: "rent",
      values: [
        { columnId: "item", value: "Rent" },
        { columnId: "amount", value: 1200 },
      ],
    },
    {
      rowId: "food",
      values: [
        { columnId: "item", value: "Food" },
        { columnId: "amount", value: 400 },
      ],
    },
    {
      rowId: "total",
      values: [
        { columnId: "item", value: "Total" },
        { columnId: "amount", value: "=SUM(B1:B2)" },
      ],
    },
  ],
};

const RATES: SpreadsheetSheetInput = {
  id: "rates",
  name: "Rates",
  columns: [workbookColumn("rate", { formulas: true })],
  rows: [
    { rowId: "tax", values: [{ columnId: "rate", value: 0.1 }] },
    { rowId: "taxed", values: [{ columnId: "rate", value: "=Budget!B3*(1+A1)" }] },
    { rowId: "blank", values: [] },
  ],
};

/** A transaction that sets cells of the budget sheet. */
function setCells(
  id: string,
  cells: readonly { rowId: string; columnId: string; value: string | number | null }[],
): GridTransaction {
  return { id, origin: "edit", commands: [{ type: "set-cells", cells }] };
}

/** A workbook of the budget and rates sheets. */
function workbook(formulas = true, mode: "local" | "server" = "local"): SpreadsheetWorkbook {
  return createSpreadsheetWorkbook({ sheets: [{ ...BUDGET, mode }, RATES], formulas });
}

describe("the workbook's sheets and cells", () => {
  it("lists its sheets in order and reads their values, results and edit text", () => {
    const book = workbook();
    expect(book.sheetList().map((sheet) => sheet.name)).toEqual(["Budget", "Rates"]);
    expect(book.hasFormulas).toBe(true);
    expect(book.value("budget", "rent", "amount")).toBe(1200);
    expect(book.value("nowhere", "rent", "amount")).toBeNull();
    expect(book.isFormula("budget", "total", "amount")).toBe(true);
    expect(book.isFormula("budget", "rent", "amount")).toBe(false);
    expect(book.isFormula("budget", "total", "nowhere")).toBe(false);
    expect(book.result("budget", "total", "amount")).toEqual({ kind: "number", value: 1600 });
    expect(book.result("rates", "taxed", "rate")).toEqual({ kind: "number", value: 1760 });
    expect(book.result("budget", "rent", "item")).toEqual({ kind: "text", value: "Rent" });
    expect(book.editText("budget", "total", "amount")).toBe("=SUM(B1:B2)");
    expect(book.editText("budget", "rent", "amount")).toBe("1200");
    expect(book.editText("budget", "rent", "nowhere")).toBe("");
    expect(book.column("budget", "item")?.label).toBe("Item");
    expect(book.column("budget", "nowhere")).toBeNull();
    expect(book.sheet("nowhere")).toBeNull();
    expect(book.warnings).toEqual([]);
  });

  it("reads literals as the engine would without formulas, and shows formula text as it is", () => {
    const book = workbook(false);
    expect(book.hasFormulas).toBe(false);
    expect(book.isFormula("budget", "total", "amount")).toBe(false);
    expect(book.result("budget", "total", "amount")).toEqual({ kind: "text", value: "=SUM(B1:B2)" });
    expect(book.result("budget", "rent", "amount")).toEqual({ kind: "number", value: 1200 });
    expect(book.result("budget", "nowhere", "amount")).toEqual({ kind: "empty" });
    expect(book.editText("budget", "total", "amount")).toBe("=SUM(B1:B2)");
    expect(book.names()).toEqual([]);
    expect(book.shiftFormula("=A1", { rows: 1, columns: 0 })).toBe("=A1");
    expect(book.commandContext("budget").formulaFiller).toBeUndefined();
  });

  it("reads logicals and empty text as results", () => {
    const book = createSpreadsheetWorkbook({
      sheets: [
        { id: "s", name: "S", columns: [workbookColumn("a")], rows: [{ rowId: "r", values: [{ columnId: "a", value: true }] }] },
      ],
    });
    expect(book.result("s", "r", "a")).toEqual({ kind: "boolean", value: true });
    book.execute("s", setCells("t", [{ rowId: "r", columnId: "a", value: "" }]));
    expect(book.result("s", "r", "a")).toEqual({ kind: "empty" });
  });

  it("shows each cell in its format, the cell's own winning over the column's", () => {
    const book = workbook();
    expect(book.display("budget", "total", "amount", CONTEXT)).toMatchObject({ kind: "text", text: "1600" });
    expect(book.display("budget", "rent", "item", CONTEXT)).toMatchObject({ text: "Rent" });
    expect(book.display("budget", "rent", "nowhere", CONTEXT)).toEqual({ kind: "empty" });
    const money = ColumnFormatSchema.parse({ type: "currency", currency: "MYR" });
    book.setCellFormat("budget", [{ rowId: "total", columnId: "amount" }], money);
    expect(book.formatOf("budget", "total", "amount")).toEqual(money);
    expect(book.display("budget", "total", "amount", CONTEXT)).toMatchObject({ text: "RM 1,600.00" });
    book.setCellFormat("budget", [{ rowId: "total", columnId: "amount" }], null);
    expect(book.formatOf("budget", "total", "amount")).toBeNull();
    book.setCellFormat("nowhere", [{ rowId: "total", columnId: "amount" }], money);
    expect(book.formatOf("nowhere", "total", "amount")).toBeNull();
  });

  it("throws for two sheets with one id", () => {
    expect(() => createSpreadsheetWorkbook({ sheets: [BUDGET, BUDGET] })).toThrow('Two sheets have the id "budget".');
  });

  it("writes A1 addresses of cells and ranges", () => {
    expect(workbookCellAddress(2, 1)).toBe("B3");
    expect(workbookRangeAddress({ top: 0, bottom: 0, left: 0, right: 0 })).toBe("A1");
    expect(workbookRangeAddress({ top: 0, bottom: 4, left: 1, right: 3 })).toBe("B1:D5");
  });

  it("tells its subscribers of every change until they stop", () => {
    const book = workbook();
    const listener = vi.fn();
    const stop = book.subscribe(listener);
    book.execute("budget", setCells("t1", [{ rowId: "rent", columnId: "amount", value: 1300 }]));
    expect(listener).toHaveBeenCalledTimes(1);
    expect(book.version).toBe(1);
    stop();
    book.execute("budget", setCells("t2", [{ rowId: "rent", columnId: "amount", value: 1400 }]));
    expect(listener).toHaveBeenCalledTimes(1);
  });
});

describe("the workbook's clipboard text", () => {
  it("is the edit text of a formula, and guarded text for every other cell (spec §10)", () => {
    const book = workbook();
    book.execute("budget", setCells("t1", [{ rowId: "rent", columnId: "item", value: "=HYPERLINK(1)" }]));
    expect(book.clipboardText("budget", "total", "amount")).toBe("=SUM(B1:B2)");
    expect(book.clipboardText("budget", "rent", "item")).toBe("'=HYPERLINK(1)");
    expect(book.clipboardText("budget", "food", "item")).toBe("Food");
    expect(book.clipboardText("budget", "rent", "amount")).toBe("1200");
  });

  it("guards a formula that reaches outside the workbook, as the XLSX export does", () => {
    const book = workbook();
    book.execute(
      "budget",
      setCells("t1", [{ rowId: "total", columnId: "amount", value: '=WEBSERVICE("https://evil.example")' }]),
    );
    expect(book.clipboardText("budget", "total", "amount")).toBe('\'=WEBSERVICE("https://evil.example")');
  });

  it("guards a formula's text when the workbook has no formula engine", () => {
    expect(workbook(false).clipboardText("budget", "total", "amount")).toBe("'=SUM(B1:B2)");
  });
});

describe("the workbook's document commands", () => {
  it("applies an edit at once on a local sheet, recalculates every sheet that reads it, and undoes and redoes it", () => {
    const book = workbook();
    expect(book.execute("budget", setCells("t1", [{ rowId: "rent", columnId: "amount", value: 1000 }]))).toEqual({
      ok: true,
      changes: 1,
      commit: null,
    });
    expect(book.result("budget", "total", "amount")).toEqual({ kind: "number", value: 1400 });
    expect(book.result("rates", "taxed", "rate")).toEqual({ kind: "number", value: 1540 });
    expect(book.undo("budget", "u1")).toMatchObject({ ok: true });
    expect(book.result("budget", "total", "amount")).toEqual({ kind: "number", value: 1600 });
    expect(book.redo("budget", "r1")).toMatchObject({ ok: true });
    expect(book.value("budget", "rent", "amount")).toBe(1000);
    expect(book.undo("nowhere", "u")).toEqual({ ok: false, reason: "unknown-sheet" });
    expect(book.redo("budget", "r2")).toEqual({ ok: false, reason: "nothing-to-redo" });
  });

  it("refuses a command that cannot apply, changing nothing", () => {
    const book = workbook();
    expect(book.execute("budget", setCells("t1", [{ rowId: "ghost", columnId: "amount", value: 1 }]))).toMatchObject({
      ok: false,
      reason: "refused",
    });
    expect(book.version).toBe(0);
  });

  it("sends a server sheet's change, folds it in when applied, and rolls it back with the input kept when rejected", () => {
    const book = workbook(true, "server");
    const edit = setCells("t1", [{ rowId: "rent", columnId: "amount", value: 900 }]);
    const sent = book.execute("budget", edit);
    expect(sent).toEqual({ ok: true, changes: 1, commit: edit });
    expect(book.saveIndex("budget")?.cell("rent", "amount")).toBe("saving");
    expect(book.undo("budget", "u1")).toEqual({ ok: false, reason: "pending" });
    book.settle("budget", "t1", gridApplied("t1"));
    expect(book.saveIndex("budget")?.cell("rent", "amount")).toBeNull();

    book.execute("budget", setCells("t2", [{ rowId: "food", columnId: "amount", value: -5 }]));
    book.settle("budget", "t2", gridRejected("t2", "Amounts cannot be negative"));
    expect(book.value("budget", "food", "amount")).toBe(400);
    expect(book.result("budget", "total", "amount")).toEqual({ kind: "number", value: 1300 });
    expect(book.saveIndex("budget")?.cell("food", "amount")).toBe("failed");
    expect(book.sheet("budget")?.document.issues).toHaveLength(1);

    expect(book.retry("budget", "t2", "t3")).toMatchObject({ ok: true, commit: { id: "t3", supersedes: "t2" } });
    expect(book.value("budget", "food", "amount")).toBe(-5);
    expect(book.retry("budget", "t2", "t4")).toEqual({ ok: false, reason: "unknown-issue" });
    book.settle("budget", "t3", gridRejected("t3", "Still negative"));
    book.dismiss("budget", "t3");
    expect(book.sheet("budget")?.document.issues).toEqual([]);
    book.settle("nowhere", "t3", gridApplied("t3"));
    book.dismiss("nowhere", "t3");
    expect(book.saveIndex("nowhere")).toBeNull();
  });

  it("keeps the server's values after a conflict when the person chooses theirs", () => {
    const book = workbook(true, "server");
    book.execute("budget", setCells("t1", [{ rowId: "rent", columnId: "amount", value: 900 }]));
    book.settle(
      "budget",
      "t1",
      gridConflict(
        "t1",
        [{ rowId: "rent", columnId: "amount", message: "Changed by Aisyah" }],
        [{ rowId: "rent", columnId: "amount", server: 1250 }],
      ),
    );
    expect(book.saveIndex("budget")?.cell("rent", "amount")).toBe("conflict");
    expect(book.keepTheirs("budget", "t1")).toBe(true);
    expect(book.value("budget", "rent", "amount")).toBe(1250);
    expect(book.result("budget", "total", "amount")).toEqual({ kind: "number", value: 1650 });
    expect(book.keepTheirs("budget", "t1")).toBe(false);
    expect(book.keepTheirs("nowhere", "t1")).toBe(false);
  });

  it("keeps the engine's row order with inserted and deleted rows", () => {
    const book = workbook();
    book.execute("budget", {
      id: "t1",
      origin: "rows",
      commands: [{ type: "insert-rows", rows: [{ rowId: "fun", index: 0, values: [{ columnId: "amount", value: 50 }] }] }],
    });
    expect(book.editText("budget", "total", "amount")).toBe("=SUM(B2:B3)");
    book.execute("budget", { id: "t2", origin: "rows", commands: [{ type: "delete-rows", rowIds: ["fun"] }] });
    expect(book.editText("budget", "total", "amount")).toBe("=SUM(B1:B2)");
  });

  it("starts a sheet again from new rows only when they differ from what it shows", () => {
    const book = workbook();
    book.execute("budget", setCells("t1", [{ rowId: "rent", columnId: "amount", value: 1000 }]));
    const shown = [
      {
        rowId: "rent",
        values: [
          { columnId: "item", value: "Rent" },
          { columnId: "amount", value: 1000 },
        ],
      },
      {
        rowId: "food",
        values: [
          { columnId: "item", value: "Food" },
          { columnId: "amount", value: 400 },
        ],
      },
      {
        rowId: "total",
        values: [
          { columnId: "item", value: "Total" },
          { columnId: "amount", value: "=SUM(B1:B2)" },
        ],
      },
    ];
    expect(book.replaceRows("budget", shown)).toBe(false);
    expect(book.sheet("budget")?.document.history.past).toHaveLength(1);
    expect(book.replaceRows("budget", shown.slice(1).concat(shown.slice(0, 1)))).toBe(true);
    expect(book.sheet("budget")?.document.history.past).toEqual([]);
    expect(book.replaceRows("budget", [{ rowId: "rent", values: [{ columnId: "amount", value: 5 }] }])).toBe(true);
    expect(book.result("rates", "taxed", "rate")).toEqual({ kind: "error", code: "#REF!", reason: "missing-reference" });
    expect(book.replaceRows("nowhere", [])).toBe(false);
  });

  it("fills formulas with their references moved, and columns by their kind", () => {
    const book = workbook();
    const context = book.commandContext("budget");
    expect(context.fillKind?.("amount")).toBe("number");
    expect(context.fillKind?.("nowhere")).toBe("auto");
    expect(context.formulaFiller?.shift("=B1*2", { rows: 1, columns: 0 })).toBe("=B2*2");
    expect(book.commandContext("nowhere").fillKind?.("amount")).toBe("auto");
  });
});

describe("the workbook's sheet and name commands", () => {
  it("adds blank sheets with the next free name and id, which formulas can read", () => {
    const book = workbook();
    expect(book.addSheet().id).toBe("sheet-1");
    const added = book.sheet("sheet-1");
    expect(added?.name).toBe("Sheet3");
    expect(added?.columns.map((column) => column.id)).toEqual(["A", "B", "C", "D", "E", "F", "G", "H", "I", "J"]);
    expect(added?.document.model.rowIds).toHaveLength(50);
    book.execute("sheet-1", setCells("t1", [{ rowId: "row-1", columnId: "A", value: "=Budget!B1+1" }]));
    expect(book.result("sheet-1", "row-1", "A")).toEqual({ kind: "number", value: 1201 });
  });

  it("skips a name or an id that is taken, and keeps blank sheets to a sane size", () => {
    const book = createSpreadsheetWorkbook({
      sheets: [
        { ...BUDGET, id: "sheet-1", name: "Sheet2" },
        { ...RATES, id: "sheet-2", name: "sheet3" },
      ],
      blankSheet: { rows: 0.5, columns: 5000 },
    });
    expect(book.addSheet().id).toBe("sheet-3");
    expect(book.sheet("sheet-3")?.name).toBe("Sheet4");
    expect(book.sheet("sheet-3")?.columns).toHaveLength(1000);
    expect(book.sheet("sheet-3")?.document.model.rowIds).toHaveLength(50);
  });

  it("renames a sheet, and the formulas that read it follow", () => {
    const book = workbook();
    expect(book.renameSheet("budget", " Plan ")).toEqual({ ok: true, sheetId: "budget" });
    expect(book.editText("rates", "taxed", "rate")).toBe("=Plan!B3*(1+A1)");
    expect(book.renameSheet("budget", "rates")).toEqual({ ok: false, reason: "duplicate-name" });
    expect(book.renameSheet("budget", "a/b")).toEqual({ ok: false, reason: "invalid-name" });
    expect(book.renameSheet("nowhere", "X")).toEqual({ ok: false, reason: "unknown-sheet" });
    expect(createSpreadsheetWorkbook({ sheets: [BUDGET] }).renameSheet("budget", "Plan")).toEqual({
      ok: true,
      sheetId: "budget",
    });
  });

  it("removes a sheet, leaving #REF! in formulas that read it, but never the last sheet or one with unsaved changes", () => {
    const book = workbook();
    expect(book.removeSheet("budget")).toEqual({ ok: true, sheetId: "rates" });
    expect(book.sheetList().map((sheet) => sheet.id)).toEqual(["rates"]);
    expect(book.result("rates", "taxed", "rate")).toMatchObject({ kind: "error", code: "#REF!" });
    expect(book.removeSheet("rates")).toEqual({ ok: false, reason: "last-sheet" });
    expect(book.removeSheet("nowhere")).toEqual({ ok: false, reason: "unknown-sheet" });
    const server = workbook(false, "server");
    server.execute("budget", setCells("t1", [{ rowId: "rent", columnId: "amount", value: 1 }]));
    expect(server.removeSheet("budget")).toEqual({ ok: false, reason: "pending" });
    expect(server.removeSheet("rates")).toEqual({ ok: true, sheetId: "budget" });
    expect(server.sheetOrFirst("rates").id).toBe("budget");
    expect(server.sheetOrFirst("budget").id).toBe("budget");
  });

  it("defines named ranges, which formulas and the name box can use", () => {
    const book = workbook();
    expect(book.defineName("Costs", "budget", "$B$1:$B$2")).toEqual({ ok: true, sheetId: "budget" });
    expect(book.names()).toEqual([{ name: "Costs", sheetId: "budget", reference: "Budget!$B$1:$B$2" }]);
    expect(book.defineName("1bad", "budget", "A1")).toEqual({ ok: false, reason: "invalid-name" });
    expect(workbook(false).defineName("Costs", "budget", "A1")).toEqual({ ok: false, reason: "no-formulas" });
  });

  it("resolves what the name box names: addresses, ranges, other sheets and names", () => {
    const book = workbook();
    book.defineName("Costs", "budget", "$B$1:$B$2");
    expect(book.resolveReference("budget", "B2")).toEqual({
      sheetId: "budget",
      bounds: { top: 1, bottom: 1, left: 1, right: 1 },
    });
    expect(book.resolveReference("budget", " b3:a1 ")).toEqual({
      sheetId: "budget",
      bounds: { top: 0, bottom: 2, left: 0, right: 1 },
    });
    expect(book.resolveReference("budget", "rates!A2")).toEqual({
      sheetId: "rates",
      bounds: { top: 1, bottom: 1, left: 0, right: 0 },
    });
    expect(book.resolveReference("rates", "costs")).toEqual({
      sheetId: "budget",
      bounds: { top: 0, bottom: 1, left: 1, right: 1 },
    });
    expect(book.resolveReference("budget", "Z99")).toBeNull();
    expect(book.resolveReference("budget", "Nowhere!A1")).toBeNull();
    expect(book.resolveReference("budget", "Unknown")).toBeNull();
    expect(book.resolveReference("budget", "1+2")).toBeNull();
    expect(book.resolveReference("budget", "(")).toBeNull();
  });
});
