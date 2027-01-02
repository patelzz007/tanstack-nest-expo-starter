import * as fc from "fast-check";
import { describe, expect, it } from "vite-plus/test";

import { guardFormulaText, isFormulaRisk, isPlainNumberText } from "../../index";

describe("the formula-injection guard", () => {
  it.each([
    "=1+1",
    '=HYPERLINK("http://x")',
    "+cmd",
    "+A1",
    "-2+3",
    "@SUM(A1)",
    "\tx",
    "\r=1",
    "-",
    "+",
    "-x",
    "- 5",
    "-5x",
    "-0x10",
    "＝1",
    "＋1",
    "－1",
    "＠x",
  ])("escapes %j with an apostrophe", (text: string) => {
    expect(isFormulaRisk(text)).toBe(true);
    expect(guardFormulaText(text)).toBe(`'${text}`);
  });

  it.each(["-5", "-1.5e3", "+3", "+1", "-0", "-.5", "+1E-7", "-5.", "-12345678901234567890"])(
    "leaves the plain number %j alone (the audit's bug)",
    (text: string) => {
      expect(isPlainNumberText(text)).toBe(true);
      expect(guardFormulaText(text)).toBe(text);
    },
  );

  it.each(["hello", "", "a=b", " =1", "'=1", "5-3", "1-2"])(
    "leaves %j alone: it does not start with a trigger",
    (text: string) => {
      expect(guardFormulaText(text)).toBe(text);
    },
  );

  it("never leaves a guarded text at risk, and never changes a plain number (properties)", () => {
    fc.assert(
      fc.property(fc.string(), (text: string) => {
        expect(isFormulaRisk(guardFormulaText(text))).toBe(false);
      }),
    );
    fc.assert(
      fc.property(fc.oneof(fc.double({ noNaN: true, noDefaultInfinity: true }), fc.integer()), (value: number) => {
        expect(guardFormulaText(String(value))).toBe(String(value));
      }),
    );
  });
});
