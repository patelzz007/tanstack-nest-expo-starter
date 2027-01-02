import { describe, expect, it } from "vite-plus/test";

import { iso4217CurrencyMinorUnitLookup, Money, resolveCurrencyUnit } from "../../index";

describe("iso4217CurrencyMinorUnitLookup", () => {
  it("gives money the ISO 4217 exponent of any listed code", () => {
    expect(iso4217CurrencyMinorUnitLookup.minorUnitExponent("MYR")).toBe(2);
    expect(iso4217CurrencyMinorUnitLookup.minorUnitExponent("JPY")).toBe(0);
    expect(iso4217CurrencyMinorUnitLookup.minorUnitExponent("KWD")).toBe(3);
    expect(iso4217CurrencyMinorUnitLookup.minorUnitExponent("CLF")).toBe(4);
  });

  it("knows nothing of a code ISO does not list, or of a malformed one", () => {
    expect(iso4217CurrencyMinorUnitLookup.minorUnitExponent("ZZZ")).toBeUndefined();
    expect(iso4217CurrencyMinorUnitLookup.minorUnitExponent("__proto__")).toBeUndefined();
  });

  it("lets money resolve a currency unit through it", () => {
    expect(resolveCurrencyUnit("KWD", iso4217CurrencyMinorUnitLookup)).toEqual({ ok: true, value: { code: "KWD", exponent: 3 } });
    expect(resolveCurrencyUnit("ZZZ", iso4217CurrencyMinorUnitLookup)).toEqual({
      ok: false,
      error: { kind: "unknown-currency", code: "ZZZ" },
    });
    const unit = resolveCurrencyUnit("JPY", iso4217CurrencyMinorUnitLookup);
    expect(unit.ok ? Money.ofMinor(1500n, unit.value).minor : null).toBe(1500n);
  });
});
