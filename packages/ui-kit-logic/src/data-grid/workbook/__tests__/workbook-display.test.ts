import { describe, expect, it } from "vite-plus/test";

import { ColumnFormatSchema, type ColumnFormatInput, type FormatContext } from "../../format/column-format";
import { formulaError } from "../../formulas/errors";
import { workbookColumn, type WorkbookColumn } from "../workbook-column";
import { displayWorkbookCell, workbookDisplayText, workbookScalarOf, type WorkbookCellDisplay } from "../workbook-display";

const CONTEXT: FormatContext = { locale: "en-MY", timeZone: "Asia/Kuala_Lumpur", nowMs: null };
const general = workbookColumn("a");

/** The display of a literal value. */
function show(
  value: string | number | boolean | null,
  format?: ColumnFormatInput,
  column: WorkbookColumn = general,
): WorkbookCellDisplay {
  return displayWorkbookCell({
    column,
    value,
    result: null,
    format: format === undefined ? null : ColumnFormatSchema.parse(format),
    context: CONTEXT,
  });
}

describe("what a cell shows", () => {
  it("writes literals in General: numbers to 15 digits at the end, logicals in the middle, text at the start", () => {
    expect(show(null)).toEqual({ kind: "empty" });
    expect(show(0.1 + 0.2)).toEqual({ kind: "text", text: "0.3", align: "end", tone: null, negative: false });
    expect(show(-4)).toEqual({ kind: "text", text: "-4", align: "end", tone: null, negative: true });
    expect(show(true)).toEqual({ kind: "text", text: "TRUE", align: "center", tone: null, negative: false });
    expect(show(false)).toMatchObject({ text: "FALSE" });
    expect(show("Rent")).toEqual({ kind: "text", text: "Rent", align: "start", tone: null, negative: false });
  });

  it("writes numbers with a format, money from major units in exact minor units", () => {
    expect(show(1234.5, { type: "number", minimumFractionDigits: 2 })).toMatchObject({ text: "1,234.50", align: "end" });
    expect(show(-1234.5, { type: "currency", currency: "MYR", negative: "parentheses" })).toMatchObject({
      text: "(RM 1,234.50)",
      negative: true,
    });
    expect(show(0.125, { type: "currency", currency: "KWD" })).toMatchObject({ text: "KWD 0.125" });
    expect(show(-3, { type: "currency", currency: "MYR", negative: "tone" })).toMatchObject({ tone: "danger" });
    expect(show(0.25, { type: "percentage", input: "ratio" })).toMatchObject({ text: "25%" });
  });

  it("shows the raw text of a value its format cannot write", () => {
    expect(show(12, { type: "currency", currency: "ZZZ" })).toEqual({ kind: "invalid", text: "12", reason: "unknown-currency" });
    expect(show(1e12, { type: "localDate" })).toEqual({ kind: "invalid", text: "1000000000000", reason: "invalid-date" });
  });

  it("writes calendar dates from epoch days, by the column's type or a date format", () => {
    const date = workbookColumn("d", { type: "date" });
    expect(show(20_849, undefined, date)).toMatchObject({ kind: "text", text: "31 Jan 2027", align: "end" });
    expect(show(20_849, { type: "localDate", style: "fullDate" })).toMatchObject({ kind: "text", align: "end" });
  });

  it("writes logicals in the consumer's words when the format says so", () => {
    expect(show(true, { type: "boolean", trueLabel: "Paid", falseLabel: "Due" })).toMatchObject({
      text: "Paid",
      align: "center",
    });
    expect(show(false, { type: "boolean", trueLabel: "Paid", falseLabel: "Due" })).toMatchObject({ text: "Due" });
    expect(show(true, { type: "text" })).toMatchObject({ text: "TRUE" });
  });

  it("writes an empty result as empty", () => {
    expect(show(null, { type: "number" })).toEqual({ kind: "empty" });
    expect(show("", { type: "text" })).toEqual({ kind: "text", text: "", align: "start", tone: null, negative: false });
  });

  it("shows a formula's result instead of its text, and an error value with its reason", () => {
    const formulas = workbookColumn("f", { formulas: true });
    const result = (
      value: Parameters<typeof displayWorkbookCell>[0]["result"],
      format?: ColumnFormatInput,
    ): WorkbookCellDisplay =>
      displayWorkbookCell({
        column: formulas,
        value: "=A1",
        result: value,
        format: format === undefined ? null : ColumnFormatSchema.parse(format),
        context: CONTEXT,
      });
    expect(result({ kind: "empty" })).toEqual({ kind: "empty" });
    expect(result(formulaError("#DIV/0!", "divide-by-zero"))).toEqual({
      kind: "error",
      code: "#DIV/0!",
      reason: "divide-by-zero",
    });
    expect(result({ kind: "text", value: "ok" })).toMatchObject({ text: "ok", align: "start" });
    expect(result({ kind: "boolean", value: true })).toMatchObject({ text: "TRUE", align: "center" });
    expect(result({ kind: "number", value: 12 }, { type: "currency", currency: "MYR" })).toMatchObject({ text: "RM 12.00" });
  });

  it("gives each display's plain text", () => {
    expect(workbookDisplayText({ kind: "empty" })).toBe("");
    expect(workbookDisplayText({ kind: "error", code: "#REF!", reason: "missing-reference" })).toBe("#REF!");
    expect(workbookDisplayText(show("x"))).toBe("x");
    expect(workbookDisplayText({ kind: "invalid", text: "12", reason: "unknown-currency" })).toBe("12");
  });
});

describe("a cell's value for conditional formatting", () => {
  it("is the value of a number, text or logical, and null for an error or an empty cell", () => {
    expect(workbookScalarOf({ kind: "number", value: 2 })).toBe(2);
    expect(workbookScalarOf({ kind: "text", value: "a" })).toBe("a");
    expect(workbookScalarOf({ kind: "boolean", value: false })).toBe(false);
    expect(workbookScalarOf(formulaError("#REF!", "missing-reference"))).toBeNull();
    expect(workbookScalarOf({ kind: "empty" })).toBeNull();
  });
});
