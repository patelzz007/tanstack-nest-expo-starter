import * as fc from "fast-check";
import { describe, expect, it } from "vite-plus/test";

import type { DocumentValue } from "../../export/document-value";
import {
  inferColumnType,
  INFERENCE_SAMPLE_SIZE,
  parseBooleanText,
  parseInstantText,
  parseLocaleNumber,
  type InferenceOptions,
} from "../type-inference";

const COMMA_DECIMAL = { decimal: "," } satisfies { decimal: "," };
const OPTIONS: InferenceOptions = { number: { decimal: "." }, timeZone: "UTC" };

/** A text value. */
function text(value: string): DocumentValue {
  return { kind: "text", text: value };
}

describe("parseLocaleNumber", () => {
  it("reads numbers by the decimal separator, with grouping in threes", () => {
    expect(parseLocaleNumber("1,234.5")).toBe(1234.5);
    expect(parseLocaleNumber("1.234,5", COMMA_DECIMAL)).toBe(1234.5);
    expect(parseLocaleNumber("1 234 567,25", COMMA_DECIMAL)).toBe(1_234_567.25);
    expect(parseLocaleNumber("-0.5")).toBe(-0.5);
    expect(parseLocaleNumber("+.5")).toBe(0.5);
    expect(parseLocaleNumber("12")).toBe(12);
    expect(parseLocaleNumber("1.5e3")).toBe(1500);
    expect(parseLocaleNumber(" 7 ")).toBe(7);
  });

  it("refuses text that is not a number, bad grouping, symbols and overflow", () => {
    expect(parseLocaleNumber("")).toBeNull();
    expect(parseLocaleNumber("-")).toBeNull();
    expect(parseLocaleNumber("12,34")).toBeNull();
    expect(parseLocaleNumber("1.234,5")).toBeNull();
    expect(parseLocaleNumber("RM 5")).toBeNull();
    expect(parseLocaleNumber("5%")).toBeNull();
    expect(parseLocaleNumber("1e999")).toBeNull();
    expect(parseLocaleNumber("0x10")).toBeNull();
  });

  it("reads back every finite number written with a point", () => {
    fc.assert(
      fc.property(fc.double({ noNaN: true, noDefaultInfinity: true }), (value: number) => {
        expect(parseLocaleNumber(String(value))).toBe(value === 0 ? 0 : value);
      }),
    );
  });
});

describe("parseBooleanText", () => {
  it("reads the usual words, without case", () => {
    expect([" Yes", "TRUE", "y"].map(parseBooleanText)).toEqual([true, true, true]);
    expect(["no", "False", "N"].map(parseBooleanText)).toEqual([false, false, false]);
    expect(["1", "maybe"].map(parseBooleanText)).toEqual([null, null]);
  });
});

describe("parseInstantText", () => {
  it("reads instants with Z or an offset exactly", () => {
    expect(parseInstantText("2027-01-01T01:00:00+08:00", "UTC")).toBe(Date.UTC(2026, 11, 31, 17));
    expect(parseInstantText("2027-01-01T01:00:00.25Z", "UTC")).toBe(Date.UTC(2027, 0, 1, 1, 0, 0, 250));
    expect(parseInstantText("2027-01-01T01:00-0530", "Asia/Kuala_Lumpur")).toBe(Date.UTC(2027, 0, 1, 6, 30));
  });

  it("reads a wall clock without an offset in the given zone, and a date alone as midnight there", () => {
    expect(parseInstantText("2027-01-01 01:00", "Asia/Kuala_Lumpur")).toBe(Date.UTC(2026, 11, 31, 17));
    expect(parseInstantText("2027-01-01", "UTC")).toBe(Date.UTC(2027, 0, 1));
    expect(parseInstantText("2027-01-01T00:00:00.5", "Asia/Kuala_Lumpur")).toBe(Date.UTC(2026, 11, 31, 16, 0, 0, 500));
  });

  it("refuses impossible dates and times, and other text", () => {
    expect(parseInstantText("2027-02-30", "UTC")).toBeNull();
    expect(parseInstantText("2027-01-01T24:00", "UTC")).toBeNull();
    expect(parseInstantText("2027-01-01T23:60", "UTC")).toBeNull();
    expect(parseInstantText("2027-01-01T23:59:60", "UTC")).toBeNull();
    expect(parseInstantText("01/02/2027", "UTC")).toBeNull();
  });
});

describe("inferColumnType", () => {
  it("is the one type every non-empty value has, a formula counting as its result", () => {
    expect(
      inferColumnType([text("1,5"), { kind: "number", number: 2 }, { kind: "empty" }], { ...OPTIONS, number: COMMA_DECIMAL }),
    ).toBe("number");
    expect(inferColumnType([text("yes"), { kind: "boolean", boolean: false }], OPTIONS)).toBe("boolean");
    expect(inferColumnType([text("2027-01-01"), { kind: "date", epochMs: 0 }], OPTIONS)).toBe("date");
    expect(inferColumnType([{ kind: "formula", formula: "1+1", result: { kind: "number", number: 2 } }], OPTIONS)).toBe("number");
  });

  it("is text for mixed values, plain text, or no values", () => {
    expect(inferColumnType([text("1"), text("yes")], OPTIONS)).toBe("text");
    expect(inferColumnType([text("Ada")], OPTIONS)).toBe("text");
    expect(inferColumnType([{ kind: "empty" }], OPTIONS)).toBe("text");
  });

  it("looks at a bounded sample", () => {
    const values: DocumentValue[] = [...Array.from({ length: INFERENCE_SAMPLE_SIZE }, (): DocumentValue => text("1")), text("x")];
    expect(inferColumnType(values, OPTIONS)).toBe("number");
  });
});
