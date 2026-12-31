import * as fc from "fast-check";
import { describe, expect, it } from "vite-plus/test";

import { DECIMAL_LIMITS, GridDecimal, type DecimalParseResult } from "../decimal";
import { divideBigIntRounded, GRID_ROUNDING_MODES, GridRoundingModeSchema } from "../rounding";

/** The parsed decimal, failing the test when the input does not parse. */
function decimal(input: string | number | bigint): GridDecimal {
  const parsed = GridDecimal.parse(input);
  if (!parsed.ok) {
    throw new Error(`"${String(input)}" did not parse`);
  }
  return parsed.value;
}

/** The reason a parse failed, or `null` when it succeeded. */
function failure(result: DecimalParseResult): string | null {
  return result.ok ? null : result.error.reason;
}

describe("GridDecimal.parse", () => {
  it("reads decimal strings, numbers and bigints exactly", () => {
    expect(decimal("0.1").toString()).toBe("0.1");
    expect(decimal("+12.50").toString()).toBe("12.5");
    expect(decimal(".5").toString()).toBe("0.5");
    expect(decimal("5.").toString()).toBe("5");
    expect(decimal("1.5e3").toString()).toBe("1500");
    expect(decimal("1E-7").toString()).toBe("0.0000001");
    expect(decimal(0.25).toString()).toBe("0.25");
    expect(decimal(1e21).toString()).toBe("1000000000000000000000");
    expect(decimal(9_007_199_254_740_993n).toString()).toBe("9007199254740993");
    expect(decimal("  42  ").toString()).toBe("42");
  });

  it("never keeps a negative zero", () => {
    expect(decimal("-0").toString()).toBe("0");
    expect(decimal("-0.000").isNegative()).toBe(false);
    expect(decimal(-0).sign()).toBe(0);
  });

  it("refuses what is not a finite decimal number, and says why", () => {
    expect(failure(GridDecimal.parse(""))).toBe("not-a-number");
    expect(failure(GridDecimal.parse("abc"))).toBe("not-a-number");
    expect(failure(GridDecimal.parse("1,000"))).toBe("not-a-number");
    expect(failure(GridDecimal.parse("0x10"))).toBe("not-a-number");
    expect(failure(GridDecimal.parse(Number.NaN))).toBe("not-a-number");
    expect(failure(GridDecimal.parse(Number.POSITIVE_INFINITY))).toBe("not-a-number");
    expect(failure(GridDecimal.parse("1".repeat(DECIMAL_LIMITS.maxInputLength + 1)))).toBe("too-long");
    expect(failure(GridDecimal.parse(`1e${DECIMAL_LIMITS.maxExponent + 1}`))).toBe("out-of-range");
    expect(failure(GridDecimal.parse(`1e-${DECIMAL_LIMITS.maxExponent + 1}`))).toBe("out-of-range");
    expect(failure(GridDecimal.parse("1"))).toBeNull();
  });

  it("keeps the refused input, shortened, for the report", () => {
    const parsed = GridDecimal.parse("x".repeat(500));
    expect(parsed.ok).toBe(false);
    if (!parsed.ok) {
      expect(parsed.error.preview.length).toBeLessThanOrEqual(DECIMAL_LIMITS.maxPreviewLength + 1);
      expect(parsed.error.preview.endsWith("…")).toBe(true);
    }
  });
});

describe("GridDecimal for a spreadsheet's number model", () => {
  it("reads a finite float through its shortest text", () => {
    expect(GridDecimal.fromFiniteNumber(0.1).toString()).toBe("0.1");
    expect(GridDecimal.fromFiniteNumber(-0).toString()).toBe("0");
    expect(GridDecimal.fromFiniteNumber(5e-324).equals(decimal("5e-324"))).toBe(true);
  });

  it("divides to significant digits at any magnitude, and refuses a zero divisor", () => {
    expect(decimal("1").dividedToSignificantDigits(decimal("3"), 5, "half-up")?.toString()).toBe("0.333333");
    expect(decimal("1e-300").dividedToSignificantDigits(decimal("3"), 3, "half-up")?.isZero()).toBe(false);
    expect(decimal("6e300").dividedToSignificantDigits(decimal("2"), 3, "half-up")?.equals(decimal("3e300"))).toBe(true);
    expect(decimal("2").dividedToSignificantDigits(decimal("3"), 2, "toward-zero")?.toString()).toBe("0.666");
    expect(decimal("1").dividedToSignificantDigits(decimal("0"), 5, "half-up")).toBeNull();
  });

  it("rounds to places either side of the point, clamped to the bounds", () => {
    expect(decimal("1250").roundToPlaces(-2, "half-up").toString()).toBe("1300");
    expect(decimal("1250").roundToPlaces(-2, "half-even").toString()).toBe("1200");
    expect(decimal("1.005").roundToPlaces(2, "half-up").toString()).toBe("1.01");
    expect(decimal("1.5").roundToPlaces(5000, "half-up").toString()).toBe("1.5");
    expect(decimal("1e300").roundToPlaces(-5000, "half-up").toString()).toBe("0");
  });
});

describe("GridDecimal arithmetic", () => {
  it("adds 0.1 and 0.2 to exactly 0.3", () => {
    expect(decimal("0.1").plus(decimal("0.2")).toString()).toBe("0.3");
    expect(decimal("0.1").plus(decimal("0.2")).equals(decimal("0.3"))).toBe(true);
  });

  it("subtracts, multiplies, negates and takes the absolute value", () => {
    expect(decimal("1").minus(decimal("0.9")).toString()).toBe("0.1");
    expect(decimal("1.1").times(decimal("1.1")).toString()).toBe("1.21");
    expect(decimal("2.5").negated().toString()).toBe("-2.5");
    expect(decimal("-2.5").abs().toString()).toBe("2.5");
    expect(decimal("0").negated().toString()).toBe("0");
  });

  it("divides to a scale with an explicit rounding mode", () => {
    const ten = decimal("10");
    const three = decimal("3");
    expect(ten.dividedBy(three, 4, "half-even")?.toString()).toBe("3.3333");
    expect(decimal("2").dividedBy(three, 2, "half-up")?.toString()).toBe("0.67");
    expect(decimal("2").dividedBy(three, 2, "toward-zero")?.toString()).toBe("0.66");
    expect(decimal("1").dividedBy(decimal("8"), 2, "half-even")?.toString()).toBe("0.12");
    expect(decimal("1").dividedBy(decimal("8"), 2, "half-up")?.toString()).toBe("0.13");
    expect(decimal("1").dividedBy(decimal("4"), 10, "half-even")?.toString()).toBe("0.25");
  });

  it("gives null for a division by zero instead of a number", () => {
    expect(decimal("1").dividedBy(decimal("0"), 2, "half-even")).toBeNull();
  });

  it("rounds with each mode, ties included", () => {
    const tie = decimal("2.5");
    const negativeTie = decimal("-2.5");
    expect(tie.round(0, "half-even").toString()).toBe("2");
    expect(decimal("3.5").round(0, "half-even").toString()).toBe("4");
    expect(tie.round(0, "half-up").toString()).toBe("3");
    expect(negativeTie.round(0, "half-up").toString()).toBe("-3");
    expect(negativeTie.round(0, "half-even").toString()).toBe("-2");
    expect(decimal("2.9").round(0, "toward-zero").toString()).toBe("2");
    expect(decimal("-2.9").round(0, "toward-zero").toString()).toBe("-2");
    expect(decimal("2.1").round(0, "away-from-zero").toString()).toBe("3");
    expect(decimal("-2.1").round(0, "away-from-zero").toString()).toBe("-3");
    expect(decimal("-0.4").round(0, "half-even").toString()).toBe("0");
  });

  it("writes a fixed number of places", () => {
    expect(decimal("1.005").toFixed(2, "half-up")).toBe("1.01");
    expect(decimal("1.005").toFixed(2, "half-even")).toBe("1.00");
    expect(decimal("12").toFixed(2, "half-even")).toBe("12.00");
    expect(decimal("-0.001").toFixed(2, "half-even")).toBe("0.00");
  });

  it("compares, and reports its sign, zero and places", () => {
    expect(decimal("1.10").compare(decimal("1.1"))).toBe(0);
    expect(decimal("-1").compare(decimal("1"))).toBe(-1);
    expect(decimal("2").compare(decimal("1"))).toBe(1);
    expect(decimal("0.000").isZero()).toBe(true);
    expect(decimal("-3").sign()).toBe(-1);
    expect(decimal("3").sign()).toBe(1);
    expect(decimal("1.250").scale()).toBe(2);
    expect(decimal("1500").scale()).toBe(0);
  });

  it("turns an integral value into a bigint with a rounding mode", () => {
    expect(decimal("12.5").toBigInt("half-even")).toBe(12n);
    expect(decimal("13.5").toBigInt("half-even")).toBe(14n);
    expect(decimal("-12.5").toBigInt("half-up")).toBe(-13n);
    expect(decimal("123456789012345678901234567890").toBigInt("half-even")).toBe(123_456_789_012_345_678_901_234_567_890n);
  });

  it("gives an approximate number only when asked, and a JSON string otherwise", () => {
    expect(decimal("0.3").toApproximateNumber()).toBe(0.3);
    expect(JSON.stringify({ total: decimal("0.30") })).toBe('{"total":"0.3"}');
  });

  it("shifts between scaled integers (minor units) and decimals exactly", () => {
    expect(GridDecimal.fromScaledBigInt(1234n, 2).toString()).toBe("12.34");
    expect(GridDecimal.fromScaledBigInt(-5n, 3).toString()).toBe("-0.005");
    expect(GridDecimal.fromScaledBigInt(7n, 0).toString()).toBe("7");
    expect(decimal("12.345").toScaledBigInt(2, "half-even")).toBe(1234n);
    expect(decimal("12.345").toScaledBigInt(2, "half-up")).toBe(1235n);
    expect(decimal("-0.5").toScaledBigInt(0, "half-even")).toBe(0n);
  });

  it("offers zero and integers without parsing", () => {
    expect(GridDecimal.zero().isZero()).toBe(true);
    expect(GridDecimal.fromBigInt(-42n).toString()).toBe("-42");
  });

  it("keeps sums exact past the float range of safe integers", () => {
    const big = decimal(Number.MAX_SAFE_INTEGER);
    expect(big.plus(decimal("2")).toString()).toBe("9007199254740993");
  });
});

describe("GridDecimal properties", () => {
  const decimalString = fc
    .tuple(fc.bigInt({ min: -(10n ** 30n), max: 10n ** 30n }), fc.integer({ min: 0, max: 12 }))
    .map(([digits, places]) => {
      const negative = digits < 0n;
      const text = (negative ? -digits : digits).toString().padStart(places + 1, "0");
      const whole = text.slice(0, text.length - places);
      const fraction = text.slice(text.length - places);
      return `${negative ? "-" : ""}${whole}${places > 0 ? `.${fraction}` : ""}`;
    });

  it("adds commutatively and associatively, with no rounding", () => {
    fc.assert(
      fc.property(decimalString, decimalString, decimalString, (left, middle, right) => {
        const a = decimal(left);
        const b = decimal(middle);
        const c = decimal(right);
        expect(a.plus(b).equals(b.plus(a))).toBe(true);
        expect(
          a
            .plus(b)
            .plus(c)
            .equals(a.plus(b.plus(c))),
        ).toBe(true);
        expect(a.plus(b).minus(b).equals(a)).toBe(true);
      }),
    );
  });

  it("round-trips through its string", () => {
    fc.assert(
      fc.property(decimalString, (text) => {
        const value = decimal(text);
        expect(decimal(value.toString()).equals(value)).toBe(true);
      }),
    );
  });
});

describe("rounding modes", () => {
  it("lists the modes it accepts", () => {
    expect(GRID_ROUNDING_MODES).toEqual(["half-even", "half-up", "toward-zero", "away-from-zero"]);
    expect(GridRoundingModeSchema.safeParse("half-even").success).toBe(true);
    expect(GridRoundingModeSchema.safeParse("bankers").success).toBe(false);
  });

  it("divides bigints with each mode", () => {
    expect(divideBigIntRounded(10n, 4n, "half-even")).toBe(2n);
    expect(divideBigIntRounded(14n, 4n, "half-even")).toBe(4n);
    expect(divideBigIntRounded(10n, 4n, "half-up")).toBe(3n);
    expect(divideBigIntRounded(-10n, 4n, "half-up")).toBe(-3n);
    expect(divideBigIntRounded(-10n, 4n, "half-even")).toBe(-2n);
    expect(divideBigIntRounded(10n, -4n, "half-even")).toBe(-2n);
    expect(divideBigIntRounded(11n, 4n, "half-even")).toBe(3n);
    expect(divideBigIntRounded(9n, 4n, "half-up")).toBe(2n);
    expect(divideBigIntRounded(9n, 4n, "toward-zero")).toBe(2n);
    expect(divideBigIntRounded(-9n, 4n, "toward-zero")).toBe(-2n);
    expect(divideBigIntRounded(9n, 4n, "away-from-zero")).toBe(3n);
    expect(divideBigIntRounded(-9n, 4n, "away-from-zero")).toBe(-3n);
    expect(divideBigIntRounded(8n, 4n, "away-from-zero")).toBe(2n);
  });

  it("refuses a zero divisor", () => {
    expect(() => divideBigIntRounded(1n, 0n, "half-even")).toThrow(RangeError);
  });

  it("agrees with the decimal rounding for every mode", () => {
    fc.assert(
      fc.property(
        fc.bigInt({ min: -(10n ** 12n), max: 10n ** 12n }),
        fc.bigInt({ min: 1n, max: 10n ** 6n }),
        fc.constantFrom(...GRID_ROUNDING_MODES),
        (numerator, denominator, mode) => {
          const viaDecimal = GridDecimal.fromBigInt(numerator).dividedBy(GridDecimal.fromBigInt(denominator), 0, mode);
          expect(viaDecimal?.toBigInt(mode)).toBe(divideBigIntRounded(numerator, denominator, mode));
        },
      ),
    );
  });
});
