import * as fc from "fast-check";
import { describe, expect, it } from "vite-plus/test";

import {
  decimalAdd,
  decimalAverage,
  decimalDivide,
  decimalMultiply,
  decimalRound,
  decimalSubtract,
  decimalSum,
} from "../decimal";

describe("decimal arithmetic", () => {
  it("adds, subtracts and multiplies decimals without float drift", () => {
    expect(decimalAdd(0.1, 0.2)).toBe(0.3);
    expect(decimalSubtract(0.3, 0.1)).toBe(0.2);
    expect(decimalMultiply(1.1, 1.1)).toBe(1.21);
  });

  it("divides to a double's precision at every magnitude", () => {
    expect(decimalDivide(0.3, 0.1)).toBe(3);
    expect(decimalDivide(1, 3)).toBe(1 / 3);
    expect(decimalDivide(1e-300, 3)).toBeCloseTo(1e-300 / 3, 315);
    expect(decimalDivide(0, 5)).toBe(0);
    expect(decimalDivide(6e300, 2)).toBe(3e300);
    expect(decimalDivide(1, 0)).toBeNull();
  });

  it("gives null when a result does not fit a double", () => {
    expect(decimalMultiply(1e308, 10)).toBeNull();
    expect(decimalAdd(1.7e308, 1.7e308)).toBeNull();
    expect(decimalSubtract(-1.7e308, 1.7e308)).toBeNull();
    expect(decimalDivide(1e308, 1e-308)).toBeNull();
  });

  it("sums and averages exactly", () => {
    expect(decimalSum([0.1, 0.2, 0.3])).toBe(0.6);
    expect(decimalSum([])).toBe(0);
    expect(decimalAverage([0.1, 0.2])).toBe(0.15);
    expect(decimalSum([1.7e308, 1.7e308])).toBeNull();
    expect(decimalAverage([1.7e308, 1.7e308])).toBeNull();
  });

  it("rounds half away from zero, to places either side of the point", () => {
    expect(decimalRound(1.005, 2)).toBe(1.01);
    expect(decimalRound(2.5, 0)).toBe(3);
    expect(decimalRound(-2.5, 0)).toBe(-3);
    expect(decimalRound(1250, -2)).toBe(1300);
    expect(decimalRound(1.5, 400)).toBe(1.5);
    expect(decimalRound(1e300, -400)).toBe(0);
  });

  it("stays within a few units in the last place of float addition for any finite operands", () => {
    const finite = fc.double({ noNaN: true, noDefaultInfinity: true, min: -1e100, max: 1e100 });
    fc.assert(
      fc.property(finite, finite, (left, right) => {
        const sum = decimalAdd(left, right);
        expect(sum).not.toBeNull();
        const scale = Math.max(Math.abs(left), Math.abs(right));
        expect(Math.abs((sum ?? 0) - (left + right))).toBeLessThanOrEqual(scale * Number.EPSILON * 2);
      }),
    );
  });
});
