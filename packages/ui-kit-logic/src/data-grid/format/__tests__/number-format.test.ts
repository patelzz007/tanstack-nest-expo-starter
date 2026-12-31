import * as fc from "fast-check";
import { describe, expect, it } from "vite-plus/test";

import { formatResultText } from "../format-result";
import { cachedNumberFormat } from "../intl-cache";
import {
  CurrencyFormatSpecSchema,
  formatCurrencyValue,
  formatNumberValue,
  formatPercentageValue,
  NumberFormatSpecSchema,
  PercentageFormatSpecSchema,
  type CurrencyFormatInput,
  type NumberFormatInput,
  type PercentageFormatInput,
} from "../number-format";

/** A number written in `en-MY` with `input`. */
function number(value: number | bigint, input: NumberFormatInput = {}, locale = "en-MY"): string {
  return formatResultText(formatNumberValue(value, NumberFormatSpecSchema.parse(input), locale), "<none>");
}

/** Minor units written in `currency`. */
function money(minor: number | bigint, currency: string, input: CurrencyFormatInput = {}, locale = "en-MY"): string {
  return formatResultText(formatCurrencyValue(minor, currency, CurrencyFormatSpecSchema.parse(input), locale), "<none>");
}

/** A percentage written with `input`. */
function percent(value: number, input: PercentageFormatInput = {}, locale = "en-MY"): string {
  return formatResultText(formatPercentageValue(value, PercentageFormatSpecSchema.parse(input), locale), "<none>");
}

describe("formatNumberValue", () => {
  it("writes precision and separators", () => {
    expect(number(1_234_567.891)).toBe("1,234,567.89");
    expect(number(1234.5, { minimumFractionDigits: 2 })).toBe("1,234.50");
    expect(number(1234.5, { useGrouping: false })).toBe("1234.5");
    expect(number(1234.5, { maximumFractionDigits: 0 })).toBe("1,235");
    expect(number(1234.5, { minimumFractionDigits: 3, maximumFractionDigits: 1 })).toBe("1,234.500");
    expect(number(12n)).toBe("12");
  });

  it("follows the locale's separators", () => {
    expect(number(1234.5, {}, "de-DE")).toBe("1.234,5");
    expect(number(1234.5, {}, "fr-FR")).toBe("1 234,5");
    expect(number(1_234_567, {}, "en-IN")).toBe("12,34,567");
  });

  it("writes compact numbers", () => {
    expect(number(1_234_567, { notation: "compact" })).toBe("1.23M");
  });

  it("writes each negative style, and says the value is negative", () => {
    expect(formatNumberValue(-1234.5, NumberFormatSpecSchema.parse({}), "en-MY")).toEqual({
      kind: "formatted",
      text: "-1,234.5",
      tone: null,
      negative: true,
    });
    expect(number(-1234.5, { negative: "parentheses" })).toBe("(1,234.5)");
    expect(formatNumberValue(-1234.5, NumberFormatSpecSchema.parse({ negative: "tone" }), "en-MY")).toEqual({
      kind: "formatted",
      text: "-1,234.5",
      tone: "danger",
      negative: true,
    });
    expect(number(1234.5, { negative: "parentheses" })).toBe("1,234.5");
  });

  it("never writes a negative zero", () => {
    expect(number(-0.001)).toBe("0");
    expect(number(-0.001, { negative: "parentheses" })).toBe("0");
    expect(formatNumberValue(-0.001, NumberFormatSpecSchema.parse({}), "en-MY")).toMatchObject({ negative: false });
  });

  it("signs a change when asked", () => {
    expect(number(12, { signDisplay: "exceptZero" })).toBe("+12");
    expect(number(-3, { signDisplay: "exceptZero" })).toBe("-3");
    expect(number(0, { signDisplay: "exceptZero" })).toBe("0");
  });

  it("reports empty, non-finite and wrongly typed values", () => {
    const spec = NumberFormatSpecSchema.parse({});
    expect(formatNumberValue(null, spec, "en-MY")).toEqual({ kind: "empty" });
    expect(formatNumberValue(undefined, spec, "en-MY")).toEqual({ kind: "empty" });
    expect(formatNumberValue(Number.NaN, spec, "en-MY")).toEqual({ kind: "invalid", reason: "not-a-number" });
    expect(formatNumberValue(Number.POSITIVE_INFINITY, spec, "en-MY")).toEqual({ kind: "invalid", reason: "not-finite" });
    expect(formatNumberValue(Number.NEGATIVE_INFINITY, spec, "en-MY")).toEqual({ kind: "invalid", reason: "not-finite" });
    expect(formatNumberValue("12", spec, "en-MY")).toEqual({ kind: "invalid", reason: "wrong-type" });
    expect(formatNumberValue(true, spec, "en-MY")).toEqual({ kind: "invalid", reason: "wrong-type" });
  });

  it("refuses an impossible precision at the edge", () => {
    expect(NumberFormatSpecSchema.safeParse({ maximumFractionDigits: 21 }).success).toBe(false);
    expect(NumberFormatSpecSchema.safeParse({ minimumFractionDigits: -1 }).success).toBe(false);
  });

  it("writes the same text for the same value every time, whatever the order of calls", () => {
    fc.assert(
      fc.property(fc.double({ noNaN: true, noDefaultInfinity: true, min: -1e12, max: 1e12 }), (value) => {
        const first = number(value);
        expect(number(value)).toBe(first);
        expect(number(-value, { negative: "parentheses" }).replace(/[()]/gu, "")).toBe(number(Math.abs(value)));
      }),
    );
  });
});

describe("formatCurrencyValue", () => {
  it.each([
    [123_450, "MYR", "RM 1,234.50"],
    [-123_450, "MYR", "-RM 1,234.50"],
    [5, "MYR", "RM 0.05"],
    [1234, "JPY", "JP¥1,234"],
    [1234, "KWD", "KWD 1.234"],
    [1234, "BHD", "BHD 1.234"],
    [12_345, "CLF", "CLF 1.2345"],
    [99_999, "USD", "US$999.99"],
    [100, "EUR", "€1.00"],
    [100, "SGD", "SGD 1.00"],
  ])("writes %i minor units of %s as %s in en-MY", (minor, currency, text) => {
    expect(money(minor, currency)).toBe(text);
  });

  it("follows the consumer's locale", () => {
    expect(money(123_450, "EUR", {}, "de-DE")).toBe("1.234,50 €");
    expect(money(123_450, "USD", {}, "en-US")).toBe("$1,234.50");
    expect(money(1234, "JPY", {}, "ja-JP")).toBe("￥1,234");
  });

  it("names the currency as asked", () => {
    expect(money(123_450, "USD", { display: "code" })).toBe("USD 1,234.50");
    expect(money(123_450, "USD", { display: "narrowSymbol" })).toBe("$1,234.50");
    expect(money(100, "MYR", { display: "name" })).toBe("1.00 Malaysian ringgits");
  });

  it("keeps amounts past the safe integer range exact", () => {
    expect(money(12_345_678_901_234_567_890_123n, "MYR")).toBe("RM 123,456,789,012,345,678,901.23");
  });

  it("writes compact amounts", () => {
    expect(money(12_345_678, "MYR", { notation: "compact" })).toBe("RM 123.5K");
  });

  it("writes each negative style", () => {
    expect(money(-123_450, "MYR", { negative: "parentheses" })).toBe("(RM 1,234.50)");
    expect(formatCurrencyValue(-1, "MYR", CurrencyFormatSpecSchema.parse({ negative: "tone" }), "en-MY")).toEqual({
      kind: "formatted",
      text: "-RM 0.01",
      tone: "danger",
      negative: true,
    });
    expect(money(250, "MYR", { signDisplay: "exceptZero" })).toBe("+RM 2.50");
  });

  it("refuses fractional amounts, unknown codes and other values", () => {
    const spec = CurrencyFormatSpecSchema.parse({});
    expect(formatCurrencyValue(1.5, "MYR", spec, "en-MY")).toEqual({ kind: "invalid", reason: "not-an-integer" });
    expect(formatCurrencyValue(2 ** 60, "MYR", spec, "en-MY")).toEqual({ kind: "invalid", reason: "not-an-integer" });
    expect(formatCurrencyValue(100, "XXX", spec, "en-MY")).toEqual({ kind: "invalid", reason: "unknown-currency" });
    expect(formatCurrencyValue(100, "rm", spec, "en-MY")).toEqual({ kind: "invalid", reason: "unknown-currency" });
    expect(formatCurrencyValue(null, "MYR", spec, "en-MY")).toEqual({ kind: "empty" });
    expect(formatCurrencyValue("100", "MYR", spec, "en-MY")).toEqual({ kind: "invalid", reason: "wrong-type" });
  });

  it("writes exactly the amount it was given, for any integer", () => {
    fc.assert(
      fc.property(fc.bigInt({ min: -(10n ** 20n), max: 10n ** 20n }), (minor) => {
        const digits = money(minor, "MYR", { display: "code" }).replace(/[^0-9]/gu, "");
        expect(BigInt(digits)).toBe(minor < 0n ? -minor : minor);
      }),
    );
  });
});

describe("formatPercentageValue", () => {
  it("reads percent units by default and ratios when asked", () => {
    expect(percent(12.5)).toBe("12.5%");
    expect(percent(0.125, { input: "ratio" })).toBe("12.5%");
    expect(percent(12.345, { maximumFractionDigits: 2 })).toBe("12.35%");
    expect(percent(12, { minimumFractionDigits: 1 })).toBe("12.0%");
    expect(percent(12.5, {}, "de-DE")).toBe("12,5 %");
  });

  it("signs a change and styles a negative", () => {
    expect(percent(4.2, { signDisplay: "exceptZero" })).toBe("+4.2%");
    expect(percent(-4.2, { negative: "parentheses" })).toBe("(4.2%)");
    expect(formatPercentageValue(Number.NaN, PercentageFormatSpecSchema.parse({}), "en-MY")).toEqual({
      kind: "invalid",
      reason: "not-a-number",
    });
  });
});

describe("the formatter cache", () => {
  it("starts again past its bound and keeps formatting", () => {
    for (let digits = 0; digits < 300; digits += 1) {
      cachedNumberFormat("en", { maximumFractionDigits: digits % 21, minimumIntegerDigits: (digits % 20) + 1 });
    }
    expect(number(1.5)).toBe("1.5");
  });
});
