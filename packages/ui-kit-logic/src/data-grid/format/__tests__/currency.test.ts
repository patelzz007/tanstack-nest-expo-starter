import * as fc from "fast-check";
import { describe, expect, it } from "vite-plus/test";

import { SALE_CURRENCY_MINOR_UNIT_EXPONENTS, SaleCurrencySchema } from "../../../money/sale-currency";
import { CurrencyCodeSchema, isKnownCurrencyCode, knownCurrencyCodes, minorUnitExponentOf } from "../currency";
import { ISO_4217_CURRENCY_COUNT, ISO_4217_MINOR_UNIT_EXPONENTS } from "../iso-4217-table";
import { minorUnitsToDecimalString, MinorUnitsSchema } from "../minor-units";

describe("the ISO 4217 table", () => {
  it("holds every active currency of List One, with its exponent", () => {
    expect(ISO_4217_MINOR_UNIT_EXPONENTS.size).toBe(ISO_4217_CURRENCY_COUNT);
    expect(ISO_4217_CURRENCY_COUNT).toBeGreaterThan(150);
    expect(knownCurrencyCodes()).toHaveLength(ISO_4217_CURRENCY_COUNT);
    expect(knownCurrencyCodes().every((code) => CurrencyCodeSchema.safeParse(code).success)).toBe(true);
  });

  it.each([
    ["JPY", 0],
    ["KRW", 0],
    ["ISK", 0],
    ["MYR", 2],
    ["USD", 2],
    ["EUR", 2],
    ["SGD", 2],
    ["KWD", 3],
    ["BHD", 3],
    ["IQD", 3],
    ["TND", 3],
    ["CLF", 4],
    ["UYW", 4],
  ])("gives %s the exponent %i", (code, exponent) => {
    expect(minorUnitExponentOf(code)).toEqual({ kind: "known", code, exponent });
    expect(isKnownCurrencyCode(code)).toBe(true);
  });

  it("agrees with the app's own sale currencies", () => {
    for (const currency of SaleCurrencySchema.options) {
      expect(minorUnitExponentOf(currency)).toEqual({
        kind: "known",
        code: currency,
        exponent: SALE_CURRENCY_MINOR_UNIT_EXPONENTS[currency],
      });
    }
  });

  it.each(["XAU", "XXX", "XDR", "ABC", "myr", "MY", "MYRR", "", "__proto__", "constructor"])(
    "reports %j as unknown instead of throwing",
    (code) => {
      expect(minorUnitExponentOf(code)).toEqual({ kind: "unknown", code });
      expect(isKnownCurrencyCode(code)).toBe(false);
    },
  );
});

describe("minor units as a decimal string", () => {
  it.each([
    [123_450, 2, "1234.50"],
    [-5, 2, "-0.05"],
    [5, 3, "0.005"],
    [7, 0, "7"],
    [-7, 0, "-7"],
    [0, 2, "0.00"],
    [1234, 4, "0.1234"],
    [12_345_678_901_234_567_890_123n, 2, "123456789012345678901.23"],
  ])("writes %s at exponent %i as %s", (minor, exponent, text) => {
    expect(minorUnitsToDecimalString(minor, exponent)).toBe(text);
  });

  it("accepts safe integers and bigints only", () => {
    expect(MinorUnitsSchema.safeParse(12).success).toBe(true);
    expect(MinorUnitsSchema.safeParse(12n).success).toBe(true);
    expect(MinorUnitsSchema.safeParse(1.5).success).toBe(false);
    expect(MinorUnitsSchema.safeParse(2 ** 60).success).toBe(false);
  });

  it("round-trips any amount exactly, at any exponent", () => {
    fc.assert(
      fc.property(fc.bigInt({ min: -(10n ** 30n), max: 10n ** 30n }), fc.integer({ min: 0, max: 4 }), (minor, exponent) => {
        const text = minorUnitsToDecimalString(minor, exponent);
        expect(BigInt(text.replace(".", ""))).toBe(minor);
        expect(text.split(".").at(1)?.length ?? 0).toBe(exponent);
      }),
    );
  });
});
