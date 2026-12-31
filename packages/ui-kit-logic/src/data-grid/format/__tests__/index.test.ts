import { describe, expect, it } from "vite-plus/test";

import * as kit from "../../../index";

describe("the formatting domain's entry", () => {
  it("is reachable from the package entry point", () => {
    expect(kit.minorUnitExponentOf("MYR")).toEqual({ kind: "known", code: "MYR", exponent: 2 });
    expect(kit.ISO_4217_MINOR_UNIT_EXPONENTS.get("JPY")).toBe(0);
    expect(kit.minorUnitsToDecimalString(5, 2)).toBe("0.05");
    expect(kit.formatResultText(kit.formatCurrencyValue(5, "MYR", kit.CurrencyFormatSpecSchema.parse({}), "en-MY"), "")).toBe(
      "RM 0.05",
    );
    expect(kit.resolveDisplayRegion({ locale: "en-MY", port: kit.UNKNOWN_VIEWER_TIME_ZONE }).timeZone).toBe("Asia/Kuala_Lumpur");
  });
});
