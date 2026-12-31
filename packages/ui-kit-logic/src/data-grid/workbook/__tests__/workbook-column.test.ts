import { describe, expect, it } from "vite-plus/test";

import { GRID_MAX_CELL_TEXT_LENGTH } from "../../transactions/record-model";
import {
  epochDayOfIsoDate,
  isoDateOfEpochDay,
  isWorkbookFormula,
  parseWorkbookCellText,
  workbookColumn,
  workbookEditTextOf,
  workbookFillKindOf,
  workbookFormulaInputOf,
} from "../workbook-column";

const general = workbookColumn("a");
const formulas = workbookColumn("f", { formulas: true });
const number = workbookColumn("n", { type: "number" });
const text = workbookColumn("t", { type: "text" });
const flag = workbookColumn("b", { type: "boolean" });
const date = workbookColumn("d", { type: "date" });

describe("a workbook column", () => {
  it("defaults to an editable general column named by its id, with no formulas and no format", () => {
    expect(general).toEqual({ id: "a", label: "a", type: "general", readOnly: false, formulas: false, format: null });
  });

  it("reads typed text as its type says", () => {
    expect(parseWorkbookCellText(general, "12.5")).toEqual({ ok: true, value: 12.5 });
    expect(parseWorkbookCellText(general, "true")).toEqual({ ok: true, value: true });
    expect(parseWorkbookCellText(general, "Rent")).toEqual({ ok: true, value: "Rent" });
    expect(parseWorkbookCellText(general, "'12")).toEqual({ ok: true, value: "12" });
    expect(parseWorkbookCellText(general, "=A1")).toEqual({ ok: true, value: "=A1" });
    expect(parseWorkbookCellText(general, "'")).toEqual({ ok: true, value: null });
    expect(parseWorkbookCellText(text, " 12 ")).toEqual({ ok: true, value: " 12 " });
    expect(parseWorkbookCellText(number, " -3e2 ")).toEqual({ ok: true, value: -300 });
    expect(parseWorkbookCellText(number, "twelve")).toEqual({ ok: false, code: "not-a-number" });
    expect(parseWorkbookCellText(number, "1e400")).toEqual({ ok: false, code: "not-a-number" });
    expect(parseWorkbookCellText(flag, " false ")).toEqual({ ok: true, value: false });
    expect(parseWorkbookCellText(flag, "TRUE")).toEqual({ ok: true, value: true });
    expect(parseWorkbookCellText(flag, "yes")).toEqual({ ok: false, code: "not-a-boolean" });
    expect(parseWorkbookCellText(date, "2027-01-31")).toEqual({ ok: true, value: 20_849 });
    expect(parseWorkbookCellText(date, "31/01/2027")).toEqual({ ok: false, code: "not-a-date" });
  });

  it("clears on empty text, keeps formulas only in formula columns, and refuses read-only and over-long text", () => {
    expect(parseWorkbookCellText(number, "")).toEqual({ ok: true, value: null });
    expect(parseWorkbookCellText(general, "")).toEqual({ ok: true, value: null });
    expect(parseWorkbookCellText(formulas, "=SUM(A1:A3)")).toEqual({ ok: true, value: "=SUM(A1:A3)" });
    expect(parseWorkbookCellText({ ...number, formulas: true }, "=A1*2")).toEqual({ ok: true, value: "=A1*2" });
    expect(parseWorkbookCellText(number, "=A1*2")).toEqual({ ok: false, code: "not-a-number" });
    expect(parseWorkbookCellText({ ...general, readOnly: true }, "1")).toEqual({ ok: false, code: "read-only" });
    expect(parseWorkbookCellText(text, "x".repeat(GRID_MAX_CELL_TEXT_LENGTH + 1))).toEqual({ ok: false, code: "too-long" });
  });

  it("opens the editor with text that types back to the same value", () => {
    expect(workbookEditTextOf(general, null)).toBe("");
    expect(workbookEditTextOf(general, 12.5)).toBe("12.5");
    expect(workbookEditTextOf(general, false)).toBe("FALSE");
    expect(workbookEditTextOf(general, "12")).toBe("'12");
    expect(workbookEditTextOf(general, "Rent")).toBe("Rent");
    expect(workbookEditTextOf(formulas, "=A1")).toBe("=A1");
    expect(workbookEditTextOf(text, "12")).toBe("12");
    expect(workbookEditTextOf(number, 3)).toBe("3");
    expect(workbookEditTextOf(flag, true)).toBe("TRUE");
    expect(workbookEditTextOf(flag, false)).toBe("FALSE");
    expect(workbookEditTextOf(date, 20_849)).toBe("2027-01-31");
    expect(workbookEditTextOf(date, 1e12)).toBe("1000000000000");
    expect(workbookEditTextOf(date, "soon")).toBe("soon");
    for (const [column, value] of [
      [general, 7],
      [general, "x"],
      [general, true],
      [number, -1.5],
      [flag, true],
      [date, 20_000],
    ] satisfies [typeof general, number | string | boolean][]) {
      expect(parseWorkbookCellText(column, workbookEditTextOf(column, value))).toEqual({ ok: true, value });
    }
  });

  it("converts calendar dates to and from epoch days, refusing days that do not exist", () => {
    expect(epochDayOfIsoDate("1970-01-02")).toBe(1);
    expect(epochDayOfIsoDate("2027-02-30")).toBeNull();
    expect(epochDayOfIsoDate("2027-13-01")).toBeNull();
    expect(epochDayOfIsoDate("27-01-01")).toBeNull();
    expect(isoDateOfEpochDay(1.4)).toBe("1970-01-02");
    expect(isoDateOfEpochDay(1e12)).toBeNull();
  });

  it("tells formulas apart and gives the engine each value's input", () => {
    expect(isWorkbookFormula(formulas, "=A1")).toBe(true);
    expect(isWorkbookFormula(general, "=A1")).toBe(false);
    expect(isWorkbookFormula(formulas, "A1")).toBe(false);
    expect(isWorkbookFormula(formulas, 1)).toBe(false);
    expect(workbookFormulaInputOf(general, null)).toEqual({ kind: "empty" });
    expect(workbookFormulaInputOf(general, 2)).toEqual({ kind: "number", value: 2 });
    expect(workbookFormulaInputOf(general, true)).toEqual({ kind: "boolean", value: true });
    expect(workbookFormulaInputOf(general, "=A1")).toEqual({ kind: "text", value: "=A1" });
    expect(workbookFormulaInputOf(formulas, "=A1")).toEqual({ kind: "formula", text: "=A1" });
    expect(workbookFormulaInputOf(formulas, "Rent")).toEqual({ kind: "text", value: "Rent" });
  });

  it("fills dates by the calendar, numbers by their step, and the rest as they look", () => {
    expect([date, number, text, general, flag].map(workbookFillKindOf)).toEqual(["date", "number", "text", "auto", "auto"]);
  });
});
