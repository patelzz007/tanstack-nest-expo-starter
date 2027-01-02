import { describe, expect, it } from "vite-plus/test";

import type { AggregateValue } from "../../aggregation/aggregate-value";
import { GridDecimal } from "../../decimal/decimal";
import { Money } from "../../money/money";
import { aggregateDisplayText, formatAggregateValue, type AggregateDisplay } from "../aggregate-format";
import { ColumnFormatSchema, type ColumnFormatInput } from "../column-format";

const MYR = { code: "MYR", exponent: 2 };

/** An exact decimal aggregate of `text`. */
function decimal(input: string): AggregateValue {
  const parsed = GridDecimal.parse(input);
  if (!parsed.ok) throw new Error(`bad decimal ${input}`);
  return { kind: "decimal", value: parsed.value };
}

/** A money aggregate of `minor` sen. */
function sen(minor: bigint): AggregateValue {
  return { kind: "money", value: Money.ofMinor(minor, MYR) };
}

/** The text of `value` aggregated by `aggregator`, in a column formatted with `format`. */
function text(value: AggregateValue, aggregator: string, format?: ColumnFormatInput): string {
  const display = formatAggregateValue(value, {
    aggregator,
    format: format === undefined ? undefined : ColumnFormatSchema.parse(format),
    locale: "en-MY",
  });
  return aggregateDisplayText(display, { empty: "—", divisionByZero: "÷0", error: "Error", invalid: "Invalid" });
}

describe("formatAggregateValue", () => {
  it("writes money in its own currency from exact minor units", () => {
    expect(text(sen(123_450n), "sum")).toBe("RM 1,234.50");
    expect(text(sen(-123_450n), "sum", { type: "currency", currency: "MYR", negative: "parentheses" })).toBe("(RM 1,234.50)");
    expect(text(sen(10n ** 25n), "sum")).toBe("RM 100,000,000,000,000,000,000,000.00");
  });

  it("writes an exact decimal with the column's number format, keeping every digit", () => {
    expect(text(decimal("0.3"), "sum")).toBe("0.3");
    expect(text(decimal("12345678901234567890.15"), "sum", { type: "number", maximumFractionDigits: 2 })).toBe(
      "12,345,678,901,234,567,890.15",
    );
    expect(text(decimal("7.6543"), "average", { type: "number", maximumFractionDigits: 1 })).toBe("7.7");
    expect(text(decimal("-2"), "sum", { type: "number", negative: "parentheses" })).toBe("(2)");
  });

  it("writes a decimal in a percentage column in that column's units", () => {
    expect(text(decimal("12.5"), "average", { type: "percentage" })).toBe("12.5%");
  });

  it("writes a decimal in a currency column as minor units of that currency, rounded half-even", () => {
    expect(text(decimal("2.5"), "average", { type: "currency", currency: "MYR" })).toBe("RM 0.02");
    expect(text(decimal("1234"), "sum", { type: "currency", currency: "KWD" })).toBe("KWD 1.234");
  });

  it("writes a share of the total as a percentage, whatever the column's format", () => {
    expect(text(decimal("0.78861"), "percentOfTotal")).toBe("78.9%");
    expect(text(decimal("0.25"), "percentOfTotal", { type: "currency", currency: "MYR" })).toBe("25%");
  });

  it("writes counts as whole numbers", () => {
    expect(text({ kind: "count", value: 12_345 }, "count", { type: "currency", currency: "MYR" })).toBe("12,345");
    expect(text({ kind: "count", value: 0 }, "distinctCount")).toBe("0");
  });

  it("names an empty group, a division by zero and an error instead of writing a number", () => {
    expect(formatAggregateValue({ kind: "empty" }, { aggregator: "sum", locale: "en-MY" })).toEqual({ kind: "empty" });
    expect(text({ kind: "empty" }, "sum")).toBe("—");
    expect(text({ kind: "division-by-zero" }, "weightedAverage")).toBe("÷0");
    const error: AggregateValue = { kind: "error", code: "unknown-aggregator", message: "No aggregator range" };
    const display: AggregateDisplay = formatAggregateValue(error, { aggregator: "range", locale: "en-MY" });
    expect(display).toEqual({ kind: "error", code: "unknown-aggregator", message: "No aggregator range" });
    expect(text(error, "range")).toBe("Error");
  });

  it("reports a decimal the column's format cannot write as invalid", () => {
    expect(text(decimal("5"), "sum", { type: "text" })).toBe("5");
    expect(text(decimal("5"), "sum", { type: "currency", currency: "ZZZ" })).toBe("Invalid");
  });
});
