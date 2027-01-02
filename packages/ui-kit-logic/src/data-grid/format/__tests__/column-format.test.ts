import { describe, expect, it } from "vite-plus/test";

import { ColumnFormatSchema, formatCellValue, type ColumnFormatInput, type FormatContext } from "../column-format";
import type { CellScalar } from "../format-result";
import { formatResultText } from "../format-result";

/** 1:00 am on 1 January 2027 in Kuala Lumpur. */
const NEW_YEAR_IN_KL = Date.UTC(2026, 11, 31, 17, 0, 0);

const KL: FormatContext = { locale: "en-MY", timeZone: "Asia/Kuala_Lumpur", nowMs: null };

/** `value` written with `format` in `context`. */
function cell(value: CellScalar, format: ColumnFormatInput, context: FormatContext = KL): string {
  return formatResultText(formatCellValue(value, ColumnFormatSchema.parse(format), context), "<none>");
}

describe("formatCellValue", () => {
  it("writes each column type", () => {
    expect(cell("Apples", { type: "text" })).toBe("Apples");
    expect(cell(1234.5, { type: "number", minimumFractionDigits: 2 })).toBe("1,234.50");
    expect(cell(123_450, { type: "currency", currency: "MYR" })).toBe("RM 1,234.50");
    expect(cell(12.5, { type: "percentage" })).toBe("12.5%");
    expect(cell(NEW_YEAR_IN_KL, { type: "date" })).toBe("1 Jan 2027");
    expect(cell(NEW_YEAR_IN_KL, { type: "date", style: "fullDate" })).toBe("Friday, 1 January 2027");
    expect(cell(NEW_YEAR_IN_KL, { type: "time" })).toBe("01:00");
    expect(cell(NEW_YEAR_IN_KL, { type: "time", seconds: true })).toBe("01:00:00");
    expect(cell(NEW_YEAR_IN_KL, { type: "dateTime" })).toBe("1 Jan 2027, 01:00");
    expect(cell("2026-12-31", { type: "localDate" })).toBe("31 Dec 2026");
    expect(cell(true, { type: "boolean", trueLabel: "Yes", falseLabel: "No" })).toBe("Yes");
    expect(cell(false, { type: "boolean", trueLabel: "Yes", falseLabel: "No" })).toBe("No");
    expect(cell(-12.5, { type: "numberPattern", pattern: "0.0;[danger](0.0)" })).toBe("(12.5)");
    expect(cell(NEW_YEAR_IN_KL, { type: "datePattern", pattern: "yyyy-MM-dd HH:mm" })).toBe("2027-01-01 01:00");
  });

  it("writes instants in the viewer's zone, and date-only values in none", () => {
    const newYork: FormatContext = { locale: "en-MY", timeZone: "America/New_York", nowMs: null };
    expect(cell(NEW_YEAR_IN_KL, { type: "dateTime" }, newYork)).toBe("31 Dec 2026, 12:00");
    expect(cell("2026-12-31", { type: "localDate" }, newYork)).toBe("31 Dec 2026");
  });

  it("writes relative times against the clock, and the absolute time until there is one", () => {
    expect(cell(NEW_YEAR_IN_KL, { type: "relativeTime" })).toBe("1 Jan 2027, 01:00");
    expect(cell(NEW_YEAR_IN_KL, { type: "relativeTime" }, { ...KL, nowMs: NEW_YEAR_IN_KL + 3 * 60_000 })).toBe("3 minutes ago");
  });

  it("reports wrongly typed and empty text and boolean values", () => {
    const text = ColumnFormatSchema.parse({ type: "text" });
    const flag = ColumnFormatSchema.parse({ type: "boolean", trueLabel: "On", falseLabel: "Off" });
    expect(formatCellValue(null, text, KL)).toEqual({ kind: "empty" });
    expect(formatCellValue(undefined, text, KL)).toEqual({ kind: "empty" });
    expect(formatCellValue(12, text, KL)).toEqual({ kind: "invalid", reason: "wrong-type" });
    expect(formatCellValue(null, flag, KL)).toEqual({ kind: "empty" });
    expect(formatCellValue(undefined, flag, KL)).toEqual({ kind: "empty" });
    expect(formatCellValue("true", flag, KL)).toEqual({ kind: "invalid", reason: "wrong-type" });
  });

  it("falls back to the caller's text for an empty or invalid result", () => {
    expect(cell(null, { type: "text" })).toBe("<none>");
    expect(cell("x", { type: "number" })).toBe("<none>");
  });

  it("refuses invalid formats at the edge, naming the reason", () => {
    expect(ColumnFormatSchema.safeParse({ type: "currency", currency: "ringgit" }).success).toBe(false);
    expect(ColumnFormatSchema.safeParse({ type: "boolean", trueLabel: "", falseLabel: "No" }).success).toBe(false);
    const badNumber = ColumnFormatSchema.safeParse({ type: "numberPattern", pattern: "abc" });
    expect(badNumber.success).toBe(false);
    expect(badNumber.error?.issues.at(0)?.message).toBe("Invalid number pattern: unexpected-character");
    const badDate = ColumnFormatSchema.safeParse({ type: "datePattern", pattern: "Q" });
    expect(badDate.error?.issues.at(0)?.message).toBe("Invalid date pattern: unexpected-character");
    expect(ColumnFormatSchema.safeParse({ type: "sparkle" }).success).toBe(false);
  });
});
