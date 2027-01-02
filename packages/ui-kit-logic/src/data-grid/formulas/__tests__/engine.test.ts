import { describe, expect, it } from "vite-plus/test";

import { setFormulaCellInput, setFormulaCellInputs, type FormulaCellEdit } from "../commands";
import {
  createFormulaEngine,
  FormulaEngine,
  FormulaEngineConfigurationError,
  formulaCellKey,
  isValidFormulaName,
} from "../engine";
import { formulaError } from "../errors";
import { createFormulaFunctionRegistry, STANDARD_FORMULA_FUNCTIONS } from "../functions";
import { EMPTY_FORMULA_VALUE, formulaNumberValue } from "../values";
import { at, changedAddresses, editText, sheet, show, type, undo, workbook } from "./engine.fixtures";

const S1_ROWS = ["s1-r1", "s1-r2", "s1-r3", "s1-r4", "s1-r5"];

describe("building an engine", () => {
  it("starts empty with no options", () => {
    const engine = createFormulaEngine();
    expect(engine.sheetList()).toEqual([]);
    expect(engine.version).toBe(0);
    expect(engine.warnings).toEqual([]);
    expect(new FormulaEngine().sheetList()).toEqual([]);
  });

  it("takes sheets, names and cells, and works every formula out", () => {
    const s1 = sheet("s1", "Sheet1");
    const engine = createFormulaEngine({
      sheets: [s1],
      names: [{ name: "Rate", sheetId: "s1", reference: "$B$1" }],
      cells: [
        { cell: { sheetId: "s1", rowId: "s1-r1", columnId: "s1-c1" }, input: { kind: "number", value: 10 } },
        { cell: { sheetId: "s1", rowId: "s1-r1", columnId: "s1-c2" }, input: { kind: "number", value: 0.5 } },
        { cell: { sheetId: "s1", rowId: "s1-r2", columnId: "s1-c1" }, input: { kind: "formula", text: "=A1*Rate" } },
      ],
    });
    expect(show(engine, "A2")).toBe("5");
    expect(engine.version).toBe(0);
    expect(engine.sheetList()).toEqual([s1]);
    expect(engine.nameList()).toEqual([{ name: "Rate", sheetId: "s1", reference: "Sheet1!$B$1" }]);
  });

  it("warns about, and skips, what it cannot take", () => {
    const engine = createFormulaEngine({
      sheets: [sheet("s1", "Sheet1"), sheet("s2", "sheet1"), sheet("s3", "bad/name")],
      names: [{ name: "A1", sheetId: "s1", reference: "B1" }],
      cells: [
        { cell: { sheetId: "nope", rowId: "r", columnId: "c" }, input: { kind: "number", value: 1 } },
        { cell: { sheetId: "s1", rowId: "nope", columnId: "s1-c1" }, input: { kind: "number", value: 1 } },
        { cell: { sheetId: "s1", rowId: "s1-r1", columnId: "nope" }, input: { kind: "number", value: 1 } },
        { cell: { sheetId: "s1", rowId: "s1-r1", columnId: "s1-c1" }, input: { kind: "number", value: 1 } },
      ],
    });
    expect(engine.warnings.map((warning) => warning.code)).toEqual([
      "duplicate-sheet-name",
      "invalid-sheet-name",
      "invalid-name",
      "unknown-sheet",
      "unknown-row",
      "unknown-column",
    ]);
    expect(show(engine, "A1")).toBe("1");
  });

  it("throws for duplicate ids, which would corrupt every cell keyed by them", () => {
    expect(() => createFormulaEngine({ sheets: [sheet("s1", "One"), sheet("s1", "Two")] })).toThrow(
      FormulaEngineConfigurationError,
    );
    expect(() => createFormulaEngine({ sheets: [{ id: "s", name: "S", rowIds: ["r", "r"], columnIds: ["c"] }] })).toThrow(
      /hold an id twice/u,
    );
    expect(() => createFormulaEngine({ sheets: [{ id: "s", name: "S", rowIds: ["r"], columnIds: ["c", "c"] }] })).toThrow(
      FormulaEngineConfigurationError,
    );
  });
});

describe("editing cells (the SetCellInput command)", () => {
  it("works a formula out and recalculates it when a cell it reads changes", () => {
    const engine = workbook();
    type(engine, "A1", "2");
    type(engine, "B1", "=A1*10");
    type(engine, "C1", "=B1+1");
    expect(show(engine, "C1")).toBe("21");
    const result = type(engine, "A1", "3");
    expect(changedAddresses(engine, result)).toEqual(["Sheet1!A1", "Sheet1!B1", "Sheet1!C1"]);
    expect(show(engine, "C1")).toBe("31");
    expect(engine.version).toBe(4);
  });

  it("reports only cells whose value changed, besides the edited ones", () => {
    const engine = workbook();
    type(engine, "A1", "2");
    type(engine, "B1", "=IF(A1>0,1,0)");
    expect(changedAddresses(engine, type(engine, "A1", "5"))).toEqual(["Sheet1!A1"]);
  });

  it("returns the command that undoes it, and an empty input clears a cell", () => {
    const engine = workbook();
    type(engine, "A1", "2");
    type(engine, "B1", "=A1+1");
    const edit = type(engine, "A1", "");
    expect(engine.valueOf(at(engine, "A1"))).toEqual(EMPTY_FORMULA_VALUE);
    expect(show(engine, "B1")).toBe("1");
    undo(engine, edit);
    expect(show(engine, "A1")).toBe("2");
    expect(show(engine, "B1")).toBe("3");
  });

  it("applies several edits atomically, and undoes them to the inputs before the first", () => {
    const engine = workbook();
    type(engine, "A1", "1");
    const a1 = at(engine, "A1");
    const b1 = at(engine, "B1");
    const result = engine.execute(
      setFormulaCellInputs([
        { cell: a1, input: { kind: "number", value: 5 } },
        { cell: a1, input: { kind: "number", value: 6 } },
        { cell: b1, input: { kind: "formula", text: "=A1*2" } },
      ]),
    );
    expect(show(engine, "B1")).toBe("12");
    undo(engine, result);
    expect(show(engine, "A1")).toBe("1");
    expect(engine.inputOf(b1)).toEqual({ kind: "empty" });
  });

  it("refuses the whole batch when one cell is not laid out", () => {
    const engine = workbook();
    const result = engine.execute(
      setFormulaCellInputs([
        { cell: at(engine, "A1"), input: { kind: "number", value: 5 } },
        { cell: { sheetId: "s1", rowId: "gone", columnId: "s1-c1" }, input: { kind: "number", value: 6 } },
      ]),
    );
    expect(result).toEqual({ ok: false, rejection: { code: "unknown-row", message: 'Sheet "s1" has no row "gone".' } });
    expect(show(engine, "A1")).toBe("");
    expect(engine.version).toBe(0);
  });

  it("keeps imported text as text, even when it starts with =", () => {
    const engine = workbook();
    engine.execute(setFormulaCellInput(at(engine, "A1"), { kind: "text", value: "=1+2" }));
    expect(show(engine, "A1")).toBe("=1+2");
    expect(editText(engine, "A1")).toBe("'=1+2");
    type(engine, "B1", "'=3+4");
    expect(show(engine, "B1")).toBe("=3+4");
  });

  it("shows the editor the formula in the current A1 order, normalised", () => {
    const engine = workbook();
    type(engine, "A1", "=sum( b1:b2 ) + 'My Sheet'!a1");
    expect(editText(engine, "A1")).toBe("=SUM(B1:B2)+'My Sheet'!A1");
    expect(engine.inputOf(at(engine, "A1"))).toEqual({ kind: "formula", text: "=SUM(B1:B2)+'My Sheet'!A1" });
    expect(editText(engine, "D5")).toBe("");
    type(engine, "D5", "7");
    expect(editText(engine, "D5")).toBe("7");
  });

  it("gives #ERROR! for text that does not parse, and keeps the text for the editor", () => {
    const engine = workbook();
    type(engine, "A1", "=1+");
    expect(engine.valueOf(at(engine, "A1"))).toEqual(formulaError("#ERROR!", "syntax"));
    expect(editText(engine, "A1")).toBe("=1+");
  });

  it("gives #REF! for a reference to a row, column or sheet that does not exist, and keeps the text as typed", () => {
    const engine = workbook();
    type(engine, "A1", "=A100+1");
    expect(engine.valueOf(at(engine, "A1"))).toEqual(formulaError("#REF!", "literal"));
    expect(editText(engine, "A1")).toBe("=A100+1");
    type(engine, "A2", "=SUM(A1:A100)+Nowhere!A1+SUM(Nowhere!A1:A2)");
    expect(show(engine, "A2")).toBe("#REF!");
    expect(editText(engine, "A2")).toBe("=SUM(A1:A100)+Nowhere!A1+SUM(Nowhere!A1:A2)");
  });
});

describe("references bound to identities (audit D8)", () => {
  it("keeps every formula's meaning when rows are sorted, and shows the references at their new positions", () => {
    const engine = workbook();
    type(engine, "A1", "1");
    type(engine, "A2", "2");
    type(engine, "A3", "3");
    type(engine, "B1", "=A1*10");
    type(engine, "B3", "=$A$3*100");
    const sorted = S1_ROWS.toReversed();
    const result = engine.execute({ kind: "set-row-order", sheetId: "s1", rowIds: sorted });
    expect(result.ok).toBe(true);
    // Row r1 is now the fifth row and r3 the third.
    expect(show(engine, "B5")).toBe("10");
    expect(editText(engine, "B5")).toBe("=A5*10");
    expect(show(engine, "B3")).toBe("300");
    expect(editText(engine, "B3")).toBe("=$A$3*100");
    expect(engine.addressOf({ sheetId: "s1", rowId: "s1-r1", columnId: "s1-c2" })).toBe("B5");
    undo(engine, result);
    expect(editText(engine, "B1")).toBe("=A1*10");
  });

  it("undoes an edit made after a sort back to the same cells, not to the positions the formula was typed at", () => {
    const engine = workbook();
    type(engine, "A1", "1");
    type(engine, "A2", "2");
    type(engine, "B1", "=A1*10");
    engine.execute({ kind: "set-row-order", sheetId: "s1", rowIds: ["s1-r2", "s1-r1", "s1-r3", "s1-r4", "s1-r5"] });
    // B1 is now on the second row and still reads r1's A, which is A2.
    expect(editText(engine, "B2")).toBe("=A2*10");
    const overwrite = type(engine, "B2", "0");
    undo(engine, overwrite);
    expect(editText(engine, "B2")).toBe("=A2*10");
    expect(show(engine, "B2")).toBe("10");
    const removal = engine.execute({ kind: "set-row-order", sheetId: "s1", rowIds: ["s1-r2", "s1-r3", "s1-r4", "s1-r5"] });
    undo(engine, removal);
    expect(show(engine, "B2")).toBe("10");
  });

  it("binds a formula to rows that arrive after it, on another sheet, and works it out once they hold values", () => {
    const engine = createFormulaEngine({
      sheets: [sheet("s1", "Sheet1"), { id: "jan", name: "Jan", rowIds: [], columnIds: ["amount"] }],
      cells: [{ cell: { sheetId: "s1", rowId: "s1-r1", columnId: "s1-c1" }, input: { kind: "formula", text: "=Jan!A2*2" } }],
    });
    expect(show(engine, "A1")).toBe("#REF!");
    expect(editText(engine, "A1")).toBe("=Jan!A2*2");

    const arrived = engine.execute({ kind: "set-row-order", sheetId: "jan", rowIds: ["salary", "bonus"] });
    engine.execute(setFormulaCellInput({ sheetId: "jan", rowId: "bonus", columnId: "amount" }, { kind: "number", value: 21 }));
    expect(show(engine, "A1")).toBe("42");
    undo(engine, arrived);
    expect(show(engine, "A1")).toBe("#REF!");
  });

  it("keeps formulas bound when a row is inserted above them", () => {
    const engine = workbook();
    type(engine, "A1", "4");
    type(engine, "B2", "=A1+1");
    engine.execute({ kind: "set-row-order", sheetId: "s1", rowIds: ["new", ...S1_ROWS] });
    expect(show(engine, "B3")).toBe("5");
    expect(editText(engine, "B3")).toBe("=A2+1");
  });

  it("keeps formulas bound when columns move", () => {
    const engine = workbook();
    type(engine, "A1", "4");
    type(engine, "B1", "=A1*2");
    const result = engine.execute({ kind: "set-column-order", sheetId: "s1", columnIds: ["s1-c2", "s1-c1", "s1-c3", "s1-c4"] });
    expect(changedAddresses(engine, result)).toEqual([]);
    expect(show(engine, "A1")).toBe("8");
    expect(editText(engine, "A1")).toBe("=B1*2");
    undo(engine, result);
    expect(editText(engine, "B1")).toBe("=A1*2");
  });

  it("gives #REF! once a referenced row or column is deleted, and undo brings it and its cells back", () => {
    const engine = workbook();
    type(engine, "A1", "4");
    type(engine, "B2", "=A1+1");
    type(engine, "C2", "=SUM(A1:A2)");
    const result = engine.execute({ kind: "set-row-order", sheetId: "s1", rowIds: S1_ROWS.slice(1) });
    expect(changedAddresses(engine, result)).toEqual(["Sheet1!B1", "Sheet1!C1", "gone"]);
    expect(show(engine, "B1")).toBe("#REF!");
    expect(editText(engine, "B1")).toBe("=#REF!+1");
    expect(editText(engine, "C1")).toBe("=SUM(#REF!)");
    undo(engine, result);
    expect(show(engine, "A1")).toBe("4");
    expect(show(engine, "B2")).toBe("5");
    expect(show(engine, "C2")).toBe("4");

    const columns = engine.execute({ kind: "set-column-order", sheetId: "s1", columnIds: ["s1-c2", "s1-c3", "s1-c4"] });
    expect(show(engine, "A2")).toBe("#REF!");
    expect(editText(engine, "B2")).toBe("=SUM(#REF!)");
    undo(engine, columns);
    expect(show(engine, "B2")).toBe("5");
  });

  it("writes #REF! for a range whose end corner is gone", () => {
    const engine = workbook();
    type(engine, "A1", "=SUM(B1:B3)");
    engine.execute({ kind: "set-row-order", sheetId: "s1", rowIds: ["s1-r1", "s1-r2", "s1-r4", "s1-r5"] });
    expect(editText(engine, "A1")).toBe("=SUM(#REF!)");
    // An edit on the sheet still finds the formula's range broken, and leaves it so.
    type(engine, "B2", "1");
    expect(show(engine, "A1")).toBe("#REF!");
  });

  it("refuses an order for an unknown sheet or with an id twice", () => {
    const engine = workbook();
    expect(engine.execute({ kind: "set-row-order", sheetId: "nope", rowIds: [] })).toMatchObject({
      ok: false,
      rejection: { code: "unknown-sheet" },
    });
    expect(engine.execute({ kind: "set-column-order", sheetId: "s1", columnIds: ["a", "a"] })).toMatchObject({
      ok: false,
      rejection: { code: "duplicate-id" },
    });
  });
});

describe("ranges", () => {
  it("cover the cells between their corners in the current order", () => {
    const engine = workbook();
    type(engine, "A1", "1");
    type(engine, "A2", "2");
    type(engine, "A3", "3");
    type(engine, "A4", "100");
    type(engine, "B1", "=SUM(A1:A3)");
    expect(show(engine, "B1")).toBe("6");
    // Move row 4 between the corners: the range now covers it.
    engine.execute({ kind: "set-row-order", sheetId: "s1", rowIds: ["s1-r1", "s1-r4", "s1-r2", "s1-r3", "s1-r5"] });
    expect(show(engine, "B1")).toBe("106");
    expect(editText(engine, "B1")).toBe("=SUM(A1:A4)");
  });

  it("recalculate when a cell inside them changes, even one that was empty", () => {
    const engine = workbook();
    type(engine, "B1", "=SUM(A1:A5)");
    type(engine, "C1", "=B1*2");
    expect(changedAddresses(engine, type(engine, "A4", "5"))).toEqual(["Sheet1!A4", "Sheet1!B1", "Sheet1!C1"]);
    expect(show(engine, "C1")).toBe("10");
  });

  it("order formulas inside a range before the formula that reads it", () => {
    const engine = workbook();
    type(engine, "A1", "1");
    type(engine, "A2", "=A1+1");
    type(engine, "A3", "=A2+1");
    type(engine, "B1", "=SUM(A1:A3)");
    type(engine, "C1", "=SUM(A1:A5)+SUM(A2:A2)");
    type(engine, "A1", "10");
    expect(show(engine, "B1")).toBe("33");
    expect(show(engine, "C1")).toBe("44");
  });

  it("read other sheets, quoted or not", () => {
    const engine = workbook();
    type(engine, "A1", "7", "s2");
    type(engine, "B1", "8", "s2");
    type(engine, "A1", "='My Sheet'!A1+SUM('my sheet'!A1:B1)");
    expect(show(engine, "A1")).toBe("22");
    type(engine, "A1", "1", "s2");
    expect(show(engine, "A1")).toBe("10");
  });

  it("give #NUM! past the range limit, without reading the cells", () => {
    const engine = workbook({ limits: { maxRangeCells: 4 } });
    type(engine, "A1", "1");
    type(engine, "A2", "=A1");
    type(engine, "D1", "=SUM(A1:B3)");
    expect(engine.valueOf(at(engine, "D1"))).toEqual(formulaError("#NUM!", "range-too-large"));
    type(engine, "A1", "2");
    expect(show(engine, "D1")).toBe("#NUM!");
  });
});

describe("long dependency chains", () => {
  it("recalculate a chain that crosses sheets in order, every cell from the one it reads", () => {
    const rows = 300;
    const chain = Array.from({ length: rows }, (_, index: number): FormulaCellEdit[] => [
      {
        cell: { sheetId: "s1", rowId: `s1-r${String(index + 1)}`, columnId: "s1-c1" },
        input: { kind: "number", value: 1 },
      },
      {
        cell: { sheetId: "s1", rowId: `s1-r${String(index + 1)}`, columnId: "s1-c2" },
        input: { kind: "formula", text: index === 0 ? "=A1" : `=B${String(index)}+A${String(index + 1)}` },
      },
    ]).flat();
    const engine = createFormulaEngine({
      sheets: [sheet("s1", "Sheet1", rows, 2), sheet("s2", "Totals", 2, 2)],
      cells: [
        ...chain,
        {
          cell: { sheetId: "s2", rowId: "s2-r1", columnId: "s2-c1" },
          input: { kind: "formula", text: `=Sheet1!B${String(rows)}*2` },
        },
        { cell: { sheetId: "s2", rowId: "s2-r2", columnId: "s2-c1" }, input: { kind: "formula", text: "=A1+Sheet1!B1" } },
      ],
    });
    expect(show(engine, `B${String(rows)}`)).toBe(String(rows));
    expect(show(engine, "A1", "s2")).toBe(String(rows * 2));
    const result = type(engine, "A1", "11");
    expect(show(engine, `B${String(rows)}`)).toBe(String(rows + 10));
    expect(show(engine, "A1", "s2")).toBe(String((rows + 10) * 2));
    expect(show(engine, "A2", "s2")).toBe(String((rows + 10) * 2 + 11));
    expect(changedAddresses(engine, result)).toHaveLength(rows + 1 + 2);
    undo(engine, result);
    expect(show(engine, "A2", "s2")).toBe(String(rows * 2 + 1));
  });
});

describe("cycles", () => {
  it("gives #CYCLE! to every cell of a circular reference, and to the cells that read one", () => {
    const engine = workbook();
    type(engine, "A1", "=B1+1");
    type(engine, "B1", "=A1+1");
    type(engine, "C1", "=A1*2");
    expect(engine.valueOf(at(engine, "A1"))).toEqual(formulaError("#CYCLE!", "cycle"));
    expect(show(engine, "B1")).toBe("#CYCLE!");
    expect(show(engine, "C1")).toBe("#CYCLE!");
    type(engine, "B1", "5");
    expect(show(engine, "A1")).toBe("6");
    expect(show(engine, "C1")).toBe("12");
  });

  it("catches a formula that reads itself, directly or through a range", () => {
    const engine = workbook();
    type(engine, "A1", "=A1");
    type(engine, "B1", "=SUM(B1:B3)");
    expect(show(engine, "A1")).toBe("#CYCLE!");
    expect(show(engine, "B1")).toBe("#CYCLE!");
  });
});

describe("sheets", () => {
  it("adds a sheet at an index and removes it", () => {
    const engine = workbook();
    const added = engine.execute({ kind: "add-sheet", sheet: sheet("s3", "Third"), index: 0 });
    expect(engine.sheetList().map((entry) => entry.id)).toEqual(["s3", "s1", "s2"]);
    undo(engine, added);
    expect(engine.sheetList().map((entry) => entry.id)).toEqual(["s1", "s2"]);
  });

  it("refuses a duplicate id, an invalid name and a name another sheet has", () => {
    const engine = workbook();
    expect(engine.execute({ kind: "add-sheet", sheet: sheet("s1", "Other") })).toMatchObject({
      rejection: { code: "duplicate-id" },
    });
    expect(engine.execute({ kind: "add-sheet", sheet: sheet("s9", "a:b") })).toMatchObject({
      rejection: { code: "invalid-sheet-name" },
    });
    expect(engine.execute({ kind: "add-sheet", sheet: sheet("s9", "SHEET1") })).toMatchObject({
      rejection: { code: "duplicate-sheet-name" },
    });
  });

  it("renames a sheet: values stay, formulas show the new name", () => {
    const engine = workbook();
    type(engine, "A1", "3", "s2");
    type(engine, "A1", "='My Sheet'!A1*2");
    const result = engine.execute({ kind: "rename-sheet", sheetId: "s2", name: "Data" });
    expect(result).toMatchObject({ ok: true, changedCells: [] });
    expect(editText(engine, "A1")).toBe("=Data!A1*2");
    expect(show(engine, "A1")).toBe("6");
    expect(engine.execute({ kind: "rename-sheet", sheetId: "s2", name: "data" }).ok).toBe(true);
    expect(engine.execute({ kind: "rename-sheet", sheetId: "s2", name: "sheet1" })).toMatchObject({
      rejection: { code: "duplicate-sheet-name" },
    });
    expect(engine.execute({ kind: "rename-sheet", sheetId: "s2", name: "" })).toMatchObject({
      rejection: { code: "invalid-sheet-name" },
    });
    expect(engine.execute({ kind: "rename-sheet", sheetId: "nope", name: "X" })).toMatchObject({
      rejection: { code: "unknown-sheet" },
    });
    undo(engine, result);
    expect(editText(engine, "A1")).toBe("='My Sheet'!A1*2");
  });

  it("removes a sheet with its cells: references to it give #REF!, and undo brings them back", () => {
    const engine = workbook();
    type(engine, "A1", "3", "s2");
    type(engine, "A1", "='My Sheet'!A1*2");
    const result = engine.execute({ kind: "remove-sheet", sheetId: "s2" });
    expect(show(engine, "A1")).toBe("#REF!");
    expect(editText(engine, "A1")).toBe("=#REF!*2");
    expect(engine.cellAt("s1", "'My Sheet'!A1")).toBeNull();
    undo(engine, result);
    expect(show(engine, "A1")).toBe("6");
    expect(engine.sheetList().map((entry) => entry.id)).toEqual(["s1", "s2"]);
    expect(engine.execute({ kind: "remove-sheet", sheetId: "nope" })).toMatchObject({ rejection: { code: "unknown-sheet" } });
  });
});

describe("named ranges", () => {
  it("are read by formulas, recalculated when redefined, and #NAME? once removed", () => {
    const engine = workbook();
    type(engine, "B1", "0.1");
    type(engine, "B2", "0.2");
    type(engine, "A1", "=rate*10");
    expect(show(engine, "A1")).toBe("#NAME?");
    const defined = engine.execute({ kind: "define-name", definition: { name: "Rate", sheetId: "s1", reference: "$B$1" } });
    expect(changedAddresses(engine, defined)).toEqual(["Sheet1!A1"]);
    expect(show(engine, "A1")).toBe("1");
    const redefined = engine.execute({ kind: "define-name", definition: { name: "RATE", sheetId: "s1", reference: "B2" } });
    expect(show(engine, "A1")).toBe("2");
    undo(engine, redefined);
    expect(show(engine, "A1")).toBe("1");
    const removed = engine.execute({ kind: "remove-name", name: "rate" });
    expect(show(engine, "A1")).toBe("#NAME?");
    undo(engine, removed);
    expect(show(engine, "A1")).toBe("1");
    undo(engine, defined);
    expect(engine.nameList()).toEqual([]);
  });

  it("may be ranges, on another sheet, and follow their cells when rows move", () => {
    const engine = workbook();
    type(engine, "A1", "1", "s2");
    type(engine, "A2", "2", "s2");
    engine.execute({ kind: "define-name", definition: { name: "Amounts", sheetId: "s1", reference: "'My Sheet'!$A$1:$A$2" } });
    type(engine, "A1", "=SUM(Amounts)");
    expect(show(engine, "A1")).toBe("3");
    type(engine, "A2", "5", "s2");
    expect(show(engine, "A1")).toBe("6");
    engine.execute({ kind: "set-row-order", sheetId: "s2", rowIds: ["s2-r3", "s2-r1", "s2-r2", "s2-r4", "s2-r5"] });
    expect(engine.nameList()).toEqual([{ name: "Amounts", sheetId: "s1", reference: "'My Sheet'!$A$2:$A$3" }]);
    expect(show(engine, "A1")).toBe("6");
  });

  it("write #REF! once their cells are gone", () => {
    const engine = workbook();
    engine.execute({ kind: "define-name", definition: { name: "Total", sheetId: "s2", reference: "A1:A2" } });
    engine.execute({ kind: "set-row-order", sheetId: "s2", rowIds: ["s2-r1", "s2-r3"] });
    expect(engine.nameList()).toEqual([{ name: "Total", sheetId: "s2", reference: "#REF!" }]);
  });

  it("refuse an invalid name, an unknown sheet, a reference that is not a cell or range, and removing an unknown name", () => {
    const engine = workbook();
    const define = (name: string, sheetId: string, reference: string): string | null => {
      const result = engine.execute({ kind: "define-name", definition: { name, sheetId, reference } });
      return result.ok ? null : result.rejection.code;
    };
    expect(define("B2", "s1", "A1")).toBe("invalid-name");
    expect(define("TRUE", "s1", "A1")).toBe("invalid-name");
    expect(define("2x", "s1", "A1")).toBe("invalid-name");
    expect(define("Ok", "nope", "A1")).toBe("unknown-sheet");
    expect(define("Ok", "s1", "1+2")).toBe("invalid-reference");
    expect(define("Ok", "s1", "A1:")).toBe("invalid-reference");
    expect(define("Ok", "s1", "A99")).toBe("invalid-reference");
    expect(engine.execute({ kind: "remove-name", name: "Nope" })).toMatchObject({ rejection: { code: "unknown-name" } });
    expect(isValidFormulaName("Tax_2027.rate")).toBe(true);
  });
});

describe("queries", () => {
  it("give an empty cell's value, input and text", () => {
    const engine = workbook();
    const cell = at(engine, "C3");
    expect(engine.valueOf(cell)).toEqual(EMPTY_FORMULA_VALUE);
    expect(engine.inputOf(cell)).toEqual({ kind: "empty" });
    expect(engine.displayTextOf(cell)).toBe("");
  });

  it("write a cell's address and read one back", () => {
    const engine = workbook();
    const cell = at(engine, "C3", "s2");
    expect(engine.addressOf(cell)).toBe("C3");
    expect(engine.addressOf(cell, true)).toBe("'My Sheet'!C3");
    expect(engine.addressOf({ sheetId: "s1", rowId: "gone", columnId: "s1-c1" })).toBeNull();
    expect(engine.cellAt("s1", "'My Sheet'!C3")).toEqual(cell);
    expect(engine.cellAt("s1", "A1:B2")).toBeNull();
    expect(engine.cellAt("s1", "1+")).toBeNull();
    expect(engine.cellAt("s1", "Z99")).toBeNull();
  });

  it("key cells so that no two ids collide", () => {
    expect(formulaCellKey({ sheetId: "a", rowId: "b,c", columnId: "d" })).not.toBe(
      formulaCellKey({ sheetId: "a", rowId: "b", columnId: "c,d" }),
    );
  });
});

describe("copy and fill (copiedInput)", () => {
  it("moves a formula's relative references by the distance between the cells", () => {
    const engine = workbook();
    type(engine, "A1", "2");
    type(engine, "A2", "3");
    type(engine, "B1", "=A1*$A$1");
    expect(engine.copiedInput(at(engine, "B1"), at(engine, "B2"))).toEqual({ kind: "formula", text: "=A2*$A$1" });
    expect(engine.copiedInput(at(engine, "B1"), at(engine, "A1"))).toEqual({ kind: "formula", text: "=#REF!*$A$1" });
    expect(engine.copiedInput(at(engine, "A1"), at(engine, "C1"))).toEqual({ kind: "number", value: 2 });
    expect(engine.copiedInput(at(engine, "B1"), { sheetId: "s1", rowId: "gone", columnId: "s1-c1" })).toBeNull();
    expect(engine.copiedInput({ sheetId: "nope", rowId: "r", columnId: "c" }, at(engine, "B1"))).toBeNull();
  });
});

describe("bounds and the function registry", () => {
  it("gives #ERROR! for a formula past the length or depth limit, and #NUM! past the step limit", () => {
    const engine = workbook({ limits: { maxFormulaLength: 20, maxParseDepth: 2, maxEvaluationSteps: 8 } });
    type(engine, "A1", "=1+2+3+4+5+6+7+8+9+10");
    expect(engine.valueOf(at(engine, "A1"))).toEqual(formulaError("#ERROR!", "too-long"));
    type(engine, "A2", "=(((1)))");
    expect(engine.valueOf(at(engine, "A2"))).toEqual(formulaError("#ERROR!", "too-deep"));
    type(engine, "A3", "=SUM(B1:B5)+1");
    expect(engine.valueOf(at(engine, "A3"))).toEqual(formulaError("#NUM!", "step-limit"));
  });

  it("calls the functions it was given", () => {
    const functions = createFormulaFunctionRegistry([
      ...STANDARD_FORMULA_FUNCTIONS,
      { name: "TWO", minArgs: 0, maxArgs: 0, call: () => formulaNumberValue(2) },
    ]);
    const engine = workbook({ functions });
    type(engine, "A1", "=TWO()*SUM(1)");
    expect(show(engine, "A1")).toBe("2");
  });

  it("parses each text once while it stays in the cache, and evicts the oldest past its size", () => {
    const engine = workbook({ parseCacheSize: 1 });
    type(engine, "A1", "=1+1");
    type(engine, "A2", "=1+1");
    type(engine, "A3", "=2+2");
    type(engine, "A4", "=1+1");
    expect([show(engine, "A1"), show(engine, "A2"), show(engine, "A3"), show(engine, "A4")]).toEqual(["2", "2", "4", "2"]);
  });
});
