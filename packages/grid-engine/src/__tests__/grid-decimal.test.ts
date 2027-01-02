import { describe, expect, it } from "vite-plus/test";

import { GridExactDecimal, type GridRoundingMode } from "../grid-decimal.js";

/** The decimal of a finite number. */
function decimal(value: number): GridExactDecimal {
  const exact = GridExactDecimal.of(value);
  if (exact === null) throw new Error(`${String(value)} is not finite`);
  return exact;
}

/** `value / count` at `scale` places with `mode`, as wire text. */
function quotient(value: number, count: number, scale: number, mode: GridRoundingMode): string {
  return decimal(value).dividedBy(count, scale, mode).toWire();
}

describe("the exact decimal", () => {
  it("adds in base ten, so 0.1 and 0.2 make 0.3", () => {
    expect(decimal(0.1).plus(decimal(0.2)).toWire()).toBe("0.3");
    expect(GridExactDecimal.zero.plus(decimal(2 ** 60)).toWire()).toBe("1152921504606847000");
  });

  it("refuses what is not a finite number", () => {
    expect(GridExactDecimal.of(Number.NaN)).toBeNull();
    expect(GridExactDecimal.of(Number.POSITIVE_INFINITY)).toBeNull();
  });

  it("compares, tells a whole number, and writes canonical text without negative zero", () => {
    expect(decimal(1.5).compare(decimal(2))).toBe(-1);
    expect(decimal(2).compare(decimal(2))).toBe(0);
    expect(decimal(-1).compare(decimal(-2))).toBe(1);
    expect(decimal(3).isInteger()).toBe(true);
    expect(decimal(3.25).isInteger()).toBe(false);
    expect(decimal(-0).toWire()).toBe("0");
    expect(decimal(1e-7).toWire()).toBe("0.0000001");
    expect(decimal(12.5).plus(decimal(-25)).toWire()).toBe("-12.5");
  });

  it("rounds a quotient once, in each mode, ties and signs included", () => {
    expect(quotient(5, 2, 0, "half-even")).toBe("2");
    expect(quotient(7, 2, 0, "half-even")).toBe("4");
    expect(quotient(-5, 2, 0, "half-even")).toBe("-2");
    expect(quotient(5, 2, 0, "half-up")).toBe("3");
    expect(quotient(-5, 2, 0, "half-up")).toBe("-3");
    expect(quotient(29, 10, 0, "toward-zero")).toBe("2");
    expect(quotient(-29, 10, 0, "toward-zero")).toBe("-2");
    expect(quotient(21, 10, 0, "away-from-zero")).toBe("3");
    expect(quotient(-21, 10, 0, "away-from-zero")).toBe("-3");
    expect(quotient(6, 3, 0, "away-from-zero")).toBe("2");
    expect(quotient(8, 3, 0, "half-even")).toBe("3");
    expect(quotient(7, 3, 0, "half-up")).toBe("2");
  });

  it("divides decimals to the places asked for, exactly", () => {
    expect(quotient(1, 3, 4, "half-even")).toBe("0.3333");
    expect(quotient(2, 3, 4, "half-even")).toBe("0.6667");
    expect(quotient(30.3, 4, 10, "half-even")).toBe("7.575");
    expect(quotient(0.125, 1, 2, "half-even")).toBe("0.12");
    expect(quotient(0.135, 1, 2, "half-even")).toBe("0.14");
  });
});

describe("a share and a shift", () => {
  it("divides by a decimal base, rounding the magnitude once and then signing it", () => {
    expect(decimal(1).ratioTo(decimal(3), 4, "half-even")?.toWire()).toBe("0.3333");
    expect(decimal(-1).ratioTo(decimal(8), 2, "half-up")?.toWire()).toBe("-0.13");
    expect(decimal(1).ratioTo(decimal(-8), 2, "toward-zero")?.toWire()).toBe("-0.12");
    expect(decimal(-3).ratioTo(decimal(-4), 1, "away-from-zero")?.toWire()).toBe("0.8");
    expect(decimal(0).ratioTo(decimal(-4), 2, "half-even")?.toWire()).toBe("0");
  });

  it("has no share of a zero base", () => {
    expect(decimal(5).ratioTo(GridExactDecimal.zero, 2, "half-even")).toBeNull();
  });

  it("reads wire text exactly and shifts it by powers of ten", () => {
    expect(GridExactDecimal.ofWire("1500.5").shifted(2).toWire()).toBe("150050");
    expect(GridExactDecimal.ofWire("0.1").plus(GridExactDecimal.ofWire("0.2")).toWire()).toBe("0.3");
    expect(GridExactDecimal.ofWire("12").shifted(0).toWire()).toBe("12");
  });
});
