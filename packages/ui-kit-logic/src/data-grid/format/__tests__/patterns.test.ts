import * as fc from "fast-check";
import { describe, expect, it } from "vite-plus/test";

import { formatWithDatePattern, parseDatePattern, type DatePattern } from "../date-pattern";
import { formatResultText } from "../format-result";
import { formatWithNumberPattern, parseNumberPattern, type NumberPattern } from "../number-pattern";

/** A pattern the test knows to be valid. */
function numberPattern(source: string): NumberPattern {
  const parsed = parseNumberPattern(source);
  if (!parsed.ok) {
    throw new Error(`"${source}" should parse: ${parsed.error}`);
  }
  return parsed.pattern;
}

/** `value` written with `source` in `locale`. */
function withPattern(value: number, source: string, locale = "en-MY"): string {
  return formatResultText(formatWithNumberPattern(value, numberPattern(source), locale), "<none>");
}

describe("number patterns", () => {
  it.each([
    [1234.5, "#,##0.00", "1,234.50"],
    [1234.5, "0", "1235"],
    [7, "000", "007"],
    [0.5, "#.##", "0.5"],
    [1234.567, "#,##0.0#", "1,234.57"],
    [1234.5, "0.0#", "1234.5"],
    [0.256, "0.0%", "25.6%"],
    [42, '0 "units"', "42 units"],
    [42, '"Total: "0', "Total: 42"],
    [42, "$0.00", "$42.00"],
    [42, "\\#0", "#42"],
    [42, "0 ¤", "42 ¤"],
    [5, "(0)", "(5)"],
    [12.5, '0.0 "pts";(0.0 "pts")', "12.5 pts"],
  ])("writes %d with %j as %j", (value, source, text) => {
    expect(withPattern(value, source)).toBe(text);
  });

  it("uses the negative and zero sections, and their tones", () => {
    const source = '#,##0.00;[danger](#,##0.00);[muted]"–"0';
    expect(formatWithNumberPattern(-1234.5, numberPattern(source), "en-MY")).toEqual({
      kind: "formatted",
      text: "(1,234.50)",
      tone: "danger",
      negative: true,
    });
    expect(formatWithNumberPattern(0, numberPattern(source), "en-MY")).toEqual({
      kind: "formatted",
      text: "–0",
      tone: "muted",
      negative: false,
    });
    expect(formatWithNumberPattern(5, numberPattern("[success]0"), "en-MY")).toMatchObject({ tone: "success" });
    expect(withPattern(-5, "0.0")).toBe("-5.0");
    expect(withPattern(0, "0.0")).toBe("0.0");
  });

  it("follows the locale's separators", () => {
    expect(withPattern(1234.5, "#,##0.00", "de-DE")).toBe("1.234,50");
  });

  it.each([
    ["x".repeat(101), "too-long"],
    ["0;0;0;0", "too-many-sections"],
    ['"text"', "no-digits"],
    ["", "no-digits"],
    ["0;", "no-digits"],
    ['0 "a" 0', "digits-split"],
    ["0.0.0", "digits-split"],
    ['0 "open', "unclosed-quote"],
    ["0\\", "dangling-escape"],
    ["[red]0", "unknown-tone"],
    ["[danger0", "unknown-tone"],
    ["0;[purple]0", "unknown-tone"],
    ["0 e", "unexpected-character"],
    ["0".repeat(21), "too-many-digits"],
    [`0.${"#".repeat(21)}`, "too-many-digits"],
  ])("refuses %j (%s)", (source, error) => {
    expect(parseNumberPattern(source)).toEqual({ ok: false, error });
  });

  it("ignores a semicolon inside quotes or after a backslash", () => {
    expect(withPattern(3, '0 ";"')).toBe("3 ;");
    expect(withPattern(3, "0\\;")).toBe("3;");
    expect(withPattern(3, "0\\\\")).toBe("3\\");
  });

  it("groups only integer digits", () => {
    expect(withPattern(1234.5678, "0.0,0")).toBe("1234.57");
  });

  it("reports empty, non-finite and wrongly typed values", () => {
    const pattern = numberPattern("0");
    expect(formatWithNumberPattern(null, pattern, "en")).toEqual({ kind: "empty" });
    expect(formatWithNumberPattern(undefined, pattern, "en")).toEqual({ kind: "empty" });
    expect(formatWithNumberPattern(Number.NaN, pattern, "en")).toEqual({ kind: "invalid", reason: "not-a-number" });
    expect(formatWithNumberPattern(Number.POSITIVE_INFINITY, pattern, "en")).toEqual({ kind: "invalid", reason: "not-finite" });
    expect(formatWithNumberPattern(Number.NEGATIVE_INFINITY, pattern, "en")).toEqual({ kind: "invalid", reason: "not-finite" });
    expect(formatWithNumberPattern("1", pattern, "en")).toEqual({ kind: "invalid", reason: "wrong-type" });
  });

  it("never throws on any input string, and stays within its bound", () => {
    fc.assert(
      fc.property(fc.string({ maxLength: 120 }), (source) => {
        const parsed = parseNumberPattern(source);
        expect([true, false]).toContain(parsed.ok);
        if (parsed.ok) {
          expect(() => formatWithNumberPattern(-12.5, parsed.pattern, "en-MY")).not.toThrow();
        }
      }),
    );
  });
});

/** A date pattern the test knows to be valid. */
function datePattern(source: string): DatePattern {
  const parsed = parseDatePattern(source);
  if (!parsed.ok) {
    throw new Error(`"${source}" should parse: ${parsed.error}`);
  }
  return parsed.pattern;
}

describe("date patterns", () => {
  const instant = Date.UTC(2026, 11, 31, 17, 5, 9);
  const kl = { locale: "en-MY", timeZone: "Asia/Kuala_Lumpur" };

  it.each([
    ["yyyy-MM-dd", "2027-01-01"],
    ["d MMM yy", "1 Jan 27"],
    ["EEEE, d MMMM yyyy", "Friday, 1 January 2027"],
    ["EEE d/M", "Fri 1/1"],
    ["HH:mm:ss", "01:05:09"],
    ["h:mm a", "1:05 AM"],
    ["H.mm", "1.05"],
    ["hh 'o''clock'", "01 o'clock"],
    ["dd MMM 'at' HH:mm", "01 Jan at 01:05"],
    ["d ''", "1 "],
  ])("writes %j as %j in Kuala Lumpur", (source, text) => {
    expect(formatResultText(formatWithDatePattern(instant, datePattern(source), kl), "<none>")).toBe(text);
  });

  it("writes the viewer's own wall clock", () => {
    const ny = { locale: "en-US", timeZone: "America/New_York" };
    expect(formatResultText(formatWithDatePattern(instant, datePattern("yyyy-MM-dd HH:mm"), ny), "")).toBe("2026-12-31 12:05");
  });

  it.each([
    ["y".repeat(65), "too-long"],
    ["yyyy 'open", "unclosed-quote"],
    ["yyyy Q", "unexpected-character"],
    ["X", "unexpected-character"],
    ["' '", "no-fields"],
    ["", "no-fields"],
  ])("refuses %j (%s)", (source, error) => {
    expect(parseDatePattern(source)).toEqual({ ok: false, error });
  });

  it("reports empty and invalid values", () => {
    const pattern = datePattern("yyyy");
    expect(formatWithDatePattern(null, pattern, kl)).toEqual({ kind: "empty" });
    expect(formatWithDatePattern(undefined, pattern, kl)).toEqual({ kind: "empty" });
    expect(formatWithDatePattern("2026", pattern, kl)).toEqual({ kind: "invalid", reason: "invalid-date" });
    expect(formatWithDatePattern(9e15, pattern, kl)).toEqual({ kind: "invalid", reason: "invalid-date" });
    expect(formatWithDatePattern(0, pattern, { locale: "en", timeZone: "Bad/Zone" })).toEqual({
      kind: "invalid",
      reason: "invalid-date",
    });
  });

  it("never throws on any input string", () => {
    fc.assert(
      fc.property(fc.string({ maxLength: 80 }), (source) => {
        const parsed = parseDatePattern(source);
        if (parsed.ok) {
          expect(() => formatWithDatePattern(instant, parsed.pattern, kl)).not.toThrow();
        }
      }),
    );
  });
});
