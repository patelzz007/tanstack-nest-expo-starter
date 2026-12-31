import * as fc from "fast-check";
import { describe, expect, it } from "vite-plus/test";

import { GridDecimal } from "../../decimal/decimal";
import { CurrencyUnitSchema, resolveCurrencyUnit, type CurrencyMinorUnitLookup, type CurrencyUnit } from "../currency";
import { MONEY_LIMITS, Money } from "../money";
import type { MoneyError, MoneyResult } from "../money-error";

const MYR: CurrencyUnit = { code: "MYR", exponent: 2 };
const JPY: CurrencyUnit = { code: "JPY", exponent: 0 };
const KWD: CurrencyUnit = { code: "KWD", exponent: 3 };

/** A lookup over a fixed table, standing in for the format track's ISO 4217 table. */
const LOOKUP: CurrencyMinorUnitLookup = {
  minorUnitExponent: (code: string): number | undefined =>
    new Map([
      ["MYR", 2],
      ["JPY", 0],
      ["XBAD", 9],
      ["BAD", 9],
    ]).get(code),
};

/** The value of a result, failing the test when it is an error. */
function valueOf<TValue>(result: MoneyResult<TValue>): TValue {
  if (!result.ok) {
    throw new Error(`unexpected money error ${result.error.kind}`);
  }
  return result.value;
}

/** The error of a result, or `null` when it succeeded. */
function errorOf<TValue>(result: MoneyResult<TValue>): MoneyError | null {
  return result.ok ? null : result.error;
}

/** Parses an amount in `unit`, failing the test when it does not parse. */
function money(text: string, unit: CurrencyUnit = MYR): Money {
  return valueOf(Money.parse(text, unit));
}

describe("currency units", () => {
  it("resolves a code to its minor-unit exponent through the lookup port", () => {
    expect(valueOf(resolveCurrencyUnit("MYR", LOOKUP))).toEqual({ code: "MYR", exponent: 2 });
    expect(valueOf(resolveCurrencyUnit("JPY", LOOKUP))).toEqual({ code: "JPY", exponent: 0 });
  });

  it("refuses a malformed code, an unknown one, and an exponent ISO 4217 never uses", () => {
    expect(errorOf(resolveCurrencyUnit("myr", LOOKUP))).toEqual({ kind: "invalid-currency-code", code: "myr" });
    expect(errorOf(resolveCurrencyUnit("XBAD", LOOKUP))).toEqual({ kind: "invalid-currency-code", code: "XBAD" });
    expect(errorOf(resolveCurrencyUnit("USD", LOOKUP))).toEqual({ kind: "unknown-currency", code: "USD" });
    expect(errorOf(resolveCurrencyUnit("BAD", LOOKUP))).toEqual({ kind: "invalid-exponent", code: "BAD", exponent: 9 });
  });

  it("checks a unit given directly", () => {
    expect(CurrencyUnitSchema.safeParse({ code: "KWD", exponent: 3 }).success).toBe(true);
    expect(CurrencyUnitSchema.safeParse({ code: "KWD", exponent: 1.5 }).success).toBe(false);
  });
});

describe("Money from and to decimal text", () => {
  it("reads decimal text exactly into minor units", () => {
    expect(money("12.34").minor).toBe(1234n);
    expect(money("-0.05").minor).toBe(-5n);
    expect(money("+7").minor).toBe(700n);
    expect(money(".5").minor).toBe(50n);
    expect(money("3.").minor).toBe(300n);
    expect(money("1.230").minor).toBe(123n);
    expect(money("1000", JPY).minor).toBe(1000n);
    expect(money("1.234", KWD).minor).toBe(1234n);
    expect(money("-0").isZero()).toBe(true);
    expect(money(".00").isZero()).toBe(true);
  });

  it("refuses more places than the currency has, unless a rounding mode is given", () => {
    expect(errorOf(Money.parse("1.005", MYR))).toEqual({ kind: "too-precise", preview: "1.005", exponent: 2 });
    expect(valueOf(Money.parse("1.005", MYR, { rounding: "half-even" })).minor).toBe(100n);
    expect(valueOf(Money.parse("1.015", MYR, { rounding: "half-even" })).minor).toBe(102n);
    expect(valueOf(Money.parse("-1.005", MYR, { rounding: "half-up" })).minor).toBe(-101n);
    expect(valueOf(Money.parse("2.5", JPY, { rounding: "half-even" })).minor).toBe(2n);
  });

  it("refuses text that is not an amount", () => {
    expect(errorOf(Money.parse("", MYR))?.kind).toBe("invalid-amount");
    expect(errorOf(Money.parse(".", MYR))?.kind).toBe("invalid-amount");
    expect(errorOf(Money.parse("1,000.00", MYR))?.kind).toBe("invalid-amount");
    expect(errorOf(Money.parse("1e3", MYR))?.kind).toBe("invalid-amount");
    expect(errorOf(Money.parse("9".repeat(MONEY_LIMITS.maxInputLength + 1), MYR))?.kind).toBe("invalid-amount");
  });

  it("writes exact decimal text with the currency's places", () => {
    expect(money("12.3").toDecimalString()).toBe("12.30");
    expect(money("-0.05").toDecimalString()).toBe("-0.05");
    expect(money("100", JPY).toDecimalString()).toBe("100");
    expect(money("1", KWD).toDecimalString()).toBe("1.000");
    expect(money("0").toDecimalString()).toBe("0.00");
  });

  it("round-trips any amount through its text", () => {
    fc.assert(
      fc.property(fc.bigInt({ min: -(10n ** 30n), max: 10n ** 30n }), fc.constantFrom(MYR, JPY, KWD), (minor, unit) => {
        const amount = Money.ofMinor(minor, unit);
        expect(valueOf(Money.parse(amount.toDecimalString(), unit)).minor).toBe(minor);
      }),
    );
  });

  it("converts to and from an exact decimal", () => {
    expect(money("12.34").toDecimal().toString()).toBe("12.34");
    const third = GridDecimal.parse("33.335");
    expect(third.ok).toBe(true);
    if (third.ok) {
      expect(Money.fromDecimal(third.value, MYR, "half-even").minor).toBe(3334n);
      expect(Money.fromDecimal(third.value, MYR, "toward-zero").minor).toBe(3333n);
    }
  });

  it("serialises its currency, amount text and minor units, never a float", () => {
    expect(JSON.stringify(money("12.34"))).toBe('{"currency":"MYR","amount":"12.34","minor":"1234"}');
  });
});

describe("Money from minor units", () => {
  it("takes any bigint, so a total may pass Number.MAX_SAFE_INTEGER", () => {
    const huge = Money.ofMinor(2n ** 80n, MYR);
    expect(huge.minor).toBe(1_208_925_819_614_629_174_706_176n);
    expect(huge.toSafeMinorNumber()).toBeNull();
    expect(Money.ofMinor(1234n, MYR).toSafeMinorNumber()).toBe(1234);
  });

  it("takes a number only when it is a safe integer", () => {
    expect(valueOf(Money.ofMinorNumber(1234, MYR)).minor).toBe(1234n);
    expect(errorOf(Money.ofMinorNumber(12.5, MYR))).toEqual({ kind: "unsafe-integer", value: 12.5 });
    expect(errorOf(Money.ofMinorNumber(2 ** 60, MYR))?.kind).toBe("unsafe-integer");
    expect(errorOf(Money.ofMinorNumber(Number.NaN, MYR))?.kind).toBe("unsafe-integer");
  });

  it("has a zero for each currency", () => {
    expect(Money.zero(KWD).toDecimalString()).toBe("0.000");
  });
});

describe("Money arithmetic", () => {
  it("adds and subtracts exactly in one currency", () => {
    expect(valueOf(money("0.10").plus(money("0.20"))).toDecimalString()).toBe("0.30");
    expect(valueOf(money("1.00").minus(money("0.01"))).toDecimalString()).toBe("0.99");
    expect(money("5").negated().toDecimalString()).toBe("-5.00");
  });

  it("refuses to mix currencies, or the same code with another exponent", () => {
    expect(errorOf(money("1").plus(money("1", JPY)))).toEqual({ kind: "currency-mismatch", left: "MYR", right: "JPY" });
    expect(errorOf(money("1").minus(money("1", { code: "MYR", exponent: 3 })))?.kind).toBe("currency-mismatch");
    expect(errorOf(money("1").compare(money("1", JPY)))?.kind).toBe("currency-mismatch");
  });

  it("sums a list, and gives zero for none", () => {
    expect(valueOf(Money.sum([money("0.10"), money("0.20"), money("0.30")], MYR)).toDecimalString()).toBe("0.60");
    expect(valueOf(Money.sum([], MYR)).isZero()).toBe(true);
    expect(errorOf(Money.sum([money("1"), money("1", JPY)], MYR))?.kind).toBe("currency-mismatch");
  });

  it("multiplies by an integer exactly, and by a decimal with a stated rounding", () => {
    expect(money("0.07").timesInteger(3n).toDecimalString()).toBe("0.21");
    const rate = GridDecimal.parse("0.06");
    expect(rate.ok).toBe(true);
    if (rate.ok) {
      expect(money("10.25").times(rate.value, "half-even").toDecimalString()).toBe("0.62");
      expect(money("10.25").times(rate.value, "half-up").toDecimalString()).toBe("0.62");
      expect(money("10.75").times(rate.value, "half-even").toDecimalString()).toBe("0.64");
    }
  });

  it("compares and tells its sign", () => {
    expect(valueOf(money("1").compare(money("2")))).toBe(-1);
    expect(valueOf(money("2").compare(money("2.00")))).toBe(0);
    expect(valueOf(money("3").compare(money("2")))).toBe(1);
    expect(money("1").equals(money("1.00"))).toBe(true);
    expect(money("1").equals(money("1", JPY))).toBe(false);
    expect(money("-1").isNegative()).toBe(true);
    expect(money("1").isNegative()).toBe(false);
  });
});

describe("Money allocation", () => {
  it("splits 100.00 into three parts that add up: 33.34, 33.33, 33.33", () => {
    const parts = valueOf(money("100.00").split(3)).map((part) => part.toDecimalString());
    expect(parts).toEqual(["33.34", "33.33", "33.33"]);
  });

  it("allocates by ratios with the largest remainder, ties to the earlier part", () => {
    expect(valueOf(money("0.05").allocate([3, 7])).map((part) => part.toDecimalString())).toEqual(["0.02", "0.03"]);
    expect(valueOf(money("10.00").allocate([1, 0, 1])).map((part) => part.toDecimalString())).toEqual(["5.00", "0.00", "5.00"]);
    expect(valueOf(money("-100.00").split(3)).map((part) => part.toDecimalString())).toEqual(["-33.34", "-33.33", "-33.33"]);
    expect(valueOf(money("0.02").split(3)).map((part) => part.toDecimalString())).toEqual(["0.01", "0.01", "0.00"]);
  });

  it("refuses ratios it cannot allocate by", () => {
    expect(errorOf(money("1").allocate([]))).toEqual({ kind: "invalid-ratios", reason: "empty" });
    expect(errorOf(money("1").allocate([1, -1]))).toEqual({ kind: "invalid-ratios", reason: "negative-or-fractional" });
    expect(errorOf(money("1").allocate([0.5, 1]))).toEqual({ kind: "invalid-ratios", reason: "negative-or-fractional" });
    expect(errorOf(money("1").allocate([0, 0]))).toEqual({ kind: "invalid-ratios", reason: "zero-sum" });
    expect(errorOf(money("1").split(0))).toEqual({ kind: "invalid-ratios", reason: "empty" });
    expect(errorOf(money("1").split(1.5))).toEqual({ kind: "invalid-ratios", reason: "negative-or-fractional" });
    expect(errorOf(money("1").split(MONEY_LIMITS.maxAllocationParts + 1))).toEqual({
      kind: "invalid-ratios",
      reason: "too-many",
    });
    const tooManyRatios = Array.from({ length: MONEY_LIMITS.maxAllocationParts + 1 }, () => 1);
    expect(errorOf(money("1").allocate(tooManyRatios))).toEqual({ kind: "invalid-ratios", reason: "too-many" });
  });

  it("always adds up to the original amount, and never moves a share by more than one minor unit", () => {
    fc.assert(
      fc.property(
        fc.bigInt({ min: -(10n ** 20n), max: 10n ** 20n }),
        fc
          .array(fc.integer({ min: 0, max: 1000 }), { minLength: 1, maxLength: 20 })
          .filter((ratios) => ratios.some((ratio) => ratio > 0)),
        (minor, ratios) => {
          const amount = Money.ofMinor(minor, MYR);
          const parts = valueOf(amount.allocate(ratios));
          expect(parts).toHaveLength(ratios.length);
          expect(valueOf(Money.sum(parts, MYR)).minor).toBe(minor);
          const ratioSum = BigInt(ratios.reduce((total, ratio) => total + ratio, 0));
          ratios.forEach((ratio, index) => {
            const exact = GridDecimal.fromBigInt(minor * BigInt(ratio)).dividedBy(
              GridDecimal.fromBigInt(ratioSum),
              6,
              "half-even",
            );
            const share = parts.at(index);
            expect(share).toBeDefined();
            if (share !== undefined && exact !== null) {
              expect(GridDecimal.fromBigInt(share.minor).minus(exact).abs().compare(GridDecimal.fromBigInt(1n))).toBeLessThan(1);
            }
          });
        },
      ),
    );
  });
});
