import { describe, expect, it } from "vite-plus/test";

import { SALE_CURRENCY_MINOR_UNIT_EXPONENTS, SaleCurrencySchema } from "../../src/money/sale-currency";

describe("sale currencies", () => {
  it("accepts the supported codes only", () => {
    expect(SaleCurrencySchema.safeParse("MYR").success).toBe(true);
    expect(SaleCurrencySchema.safeParse("XXX").success).toBe(false);
  });

  it("gives every currency the minor-unit exponent the runtime's ISO 4217 data gives it", () => {
    for (const currency of SaleCurrencySchema.options) {
      const format = new Intl.NumberFormat("en", { style: "currency", currency });
      expect(SALE_CURRENCY_MINOR_UNIT_EXPONENTS[currency]).toBe(format.resolvedOptions().maximumFractionDigits);
    }
  });
});
