import { describe, expect, it } from "vite-plus/test";

import {
  defaultValueText,
  DocumentValueSchema,
  formulaText,
  isoInstantText,
  MAX_EPOCH_MS,
  resolvedValue,
  resolvedValueText,
  toDocumentValue,
} from "../document-value";

const NEW_YEAR_2027 = Date.UTC(2027, 0, 1);

describe("toDocumentValue", () => {
  it("keeps text as text in any column, so no data is lost", () => {
    expect(toDocumentValue("abc", "number")).toEqual({ kind: "text", text: "abc" });
    expect(toDocumentValue("", "text")).toEqual({ kind: "text", text: "" });
  });

  it("reads numbers, booleans and empties", () => {
    expect(toDocumentValue(-5, "number")).toEqual({ kind: "number", number: -5 });
    expect(toDocumentValue(true, "text")).toEqual({ kind: "boolean", boolean: true });
    expect(toDocumentValue(false, "boolean")).toEqual({ kind: "boolean", boolean: false });
    expect(toDocumentValue(null, "text")).toEqual({ kind: "empty" });
    expect(toDocumentValue(undefined, "number")).toEqual({ kind: "empty" });
  });

  it("treats NaN and the infinities as empty", () => {
    expect(toDocumentValue(Number.NaN, "number")).toEqual({ kind: "empty" });
    expect(toDocumentValue(Number.POSITIVE_INFINITY, "number")).toEqual({ kind: "empty" });
  });

  it("reads epoch milliseconds in a date column as an instant, and drops instants a Date cannot hold", () => {
    expect(toDocumentValue(NEW_YEAR_2027, "date")).toEqual({ kind: "date", epochMs: NEW_YEAR_2027 });
    expect(toDocumentValue(MAX_EPOCH_MS + 1, "date")).toEqual({ kind: "empty" });
    expect(toDocumentValue(1.5, "date")).toEqual({ kind: "empty" });
  });

  it("reads a formula with its result, without the leading =", () => {
    expect(toDocumentValue({ formula: " =SUM(A1:A2) ", result: 3 }, "number")).toEqual({
      kind: "formula",
      formula: "SUM(A1:A2)",
      result: { kind: "number", number: 3 },
    });
    expect(toDocumentValue({ formula: "A1" }, "number")).toEqual({
      kind: "formula",
      formula: "A1",
      result: { kind: "empty" },
    });
  });
});

describe("value text", () => {
  it("writes the default text of every kind", () => {
    expect(defaultValueText({ kind: "empty" })).toBe("");
    expect(defaultValueText({ kind: "text", text: "a" })).toBe("a");
    expect(defaultValueText({ kind: "number", number: 1.5 })).toBe("1.5");
    expect(defaultValueText({ kind: "boolean", boolean: false })).toBe("false");
    expect(defaultValueText({ kind: "date", epochMs: NEW_YEAR_2027 })).toBe("2027-01-01T00:00:00.000Z");
    expect(defaultValueText({ kind: "formula", formula: "A1*2", result: { kind: "number", number: 4 } })).toBe("=A1*2");
  });

  it("resolves a formula to its result", () => {
    const formula = DocumentValueSchema.parse({ kind: "formula", formula: "A1", result: { kind: "text", text: "x" } });
    expect(resolvedValue(formula)).toEqual({ kind: "text", text: "x" });
    expect(resolvedValueText(formula)).toBe("x");
    expect(resolvedValue({ kind: "number", number: 1 })).toEqual({ kind: "number", number: 1 });
  });

  it("strips the = of a formula and writes instants in ISO 8601", () => {
    expect(formulaText("=A1")).toBe("A1");
    expect(isoInstantText(0)).toBe("1970-01-01T00:00:00.000Z");
  });
});
