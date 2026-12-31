import * as fc from "fast-check";
import { describe, expect, it } from "vite-plus/test";

import { GridDecimal } from "../../decimal/decimal";
import type { CurrencyMinorUnitLookup } from "../../money/currency";
import { Money } from "../../money/money";
import type { AggregateValue } from "../aggregate-value";
import {
  AggregateValueWireSchema,
  DecimalWireSchema,
  fromWireAggregateValue,
  GRID_AGGREGATE_LIMITS,
  GridAggregateRequestSchema,
  IntegerWireSchema,
  readGridAggregateResponse,
  toWireAggregateValue,
} from "../server";

const LOOKUP: CurrencyMinorUnitLookup = {
  minorUnitExponent: (code: string): number | undefined => (code === "MYR" ? 2 : undefined),
};
const MYR = { code: "MYR", exponent: 2 };

describe("the server aggregation request", () => {
  it("fills in the defaults", () => {
    const request = GridAggregateRequestSchema.parse({
      groupBy: [{ field: "region" }],
      measures: [{ id: "amount", field: "amount", aggregations: [{ aggregator: "sum" }] }],
    });
    expect(request.groupBy).toEqual([{ field: "region", sort: { by: "key", direction: "asc", nulls: "last" } }]);
    expect(request.pivotBy).toEqual([]);
    expect(request.totals).toEqual({ subtotals: true, grand: true });
    expect(request.maxGroups).toBe(10_000);
  });

  it("refuses duplicate measure ids, no measures, and too many groups", () => {
    const measure = { id: "a", field: "amount", aggregations: [{ aggregator: "sum" }] };
    expect(GridAggregateRequestSchema.safeParse({ measures: [measure, measure] }).success).toBe(false);
    expect(GridAggregateRequestSchema.safeParse({ measures: [] }).success).toBe(false);
    expect(
      GridAggregateRequestSchema.safeParse({ measures: [measure], maxGroups: GRID_AGGREGATE_LIMITS.maxGroups + 1 }).success,
    ).toBe(false);
  });
});

describe("aggregates on the wire", () => {
  it("carries decimals and minor units as exact text, never as floats", () => {
    expect(DecimalWireSchema.safeParse("-12.5").success).toBe(true);
    expect(DecimalWireSchema.safeParse("0").success).toBe(true);
    expect(DecimalWireSchema.safeParse("-0.05").success).toBe(true);
    expect(IntegerWireSchema.safeParse("-0").success).toBe(false);
    for (const text of ["1.50", "1e3", "01", "-0", ".5", "1."]) {
      expect(DecimalWireSchema.safeParse(text).success).toBe(false);
    }
    expect(IntegerWireSchema.safeParse("123456789012345678901234567890").success).toBe(true);
    expect(IntegerWireSchema.safeParse("1.0").success).toBe(false);
    expect(AggregateValueWireSchema.safeParse({ kind: "decimal", value: 0.3 }).success).toBe(false);
  });

  it("writes each kind of aggregate", () => {
    const decimal = GridDecimal.parse("0.30");
    expect(decimal.ok).toBe(true);
    if (decimal.ok) {
      expect(toWireAggregateValue({ kind: "decimal", value: decimal.value })).toEqual({ kind: "decimal", value: "0.3" });
    }
    expect(toWireAggregateValue({ kind: "money", value: Money.ofMinor(2n ** 70n, MYR) })).toEqual({
      kind: "money",
      currency: "MYR",
      minor: "1180591620717411303424",
    });
    expect(toWireAggregateValue({ kind: "count", value: 3 })).toEqual({ kind: "count", value: 3 });
    expect(toWireAggregateValue({ kind: "empty" })).toEqual({ kind: "empty" });
  });

  it("reads each kind back into the grid's values", () => {
    const decimal = fromWireAggregateValue({ kind: "decimal", value: "-12.5" }, LOOKUP);
    expect(decimal.kind === "decimal" && decimal.value.toString()).toBe("-12.5");
    const money = fromWireAggregateValue({ kind: "money", currency: "MYR", minor: "1234" }, LOOKUP);
    expect(money.kind === "money" && money.value.toDecimalString()).toBe("12.34");
    expect(fromWireAggregateValue({ kind: "division-by-zero" }, LOOKUP)).toEqual({ kind: "division-by-zero" });
    expect(fromWireAggregateValue({ kind: "error", code: "unknown-aggregator", message: "m" }, LOOKUP)).toEqual({
      kind: "error",
      code: "unknown-aggregator",
      message: "m",
    });
  });

  it("turns what it cannot read into invalid-response errors", () => {
    expect(fromWireAggregateValue({ kind: "money", currency: "USD", minor: "1" }, LOOKUP)).toMatchObject({
      code: "invalid-response",
    });
    expect(fromWireAggregateValue({ kind: "money", currency: "MYR", minor: "1.5" }, LOOKUP)).toMatchObject({
      code: "invalid-response",
    });
    expect(fromWireAggregateValue({ kind: "decimal", value: "lots" }, LOOKUP)).toMatchObject({ code: "invalid-response" });
  });

  it("round-trips any decimal and money aggregate exactly", () => {
    const value: fc.Arbitrary<AggregateValue> = fc.oneof(
      fc
        .tuple(fc.bigInt({ min: -(10n ** 40n), max: 10n ** 40n }), fc.integer({ min: 0, max: 20 }))
        .map(([units, scale]): AggregateValue => ({
          kind: "decimal",
          value: GridDecimal.fromScaledBigInt(units, scale),
        })),
      fc
        .bigInt({ min: -(10n ** 40n), max: 10n ** 40n })
        .map((minor): AggregateValue => ({ kind: "money", value: Money.ofMinor(minor, MYR) })),
    );
    fc.assert(
      fc.property(value, (original) => {
        const wire = toWireAggregateValue(original);
        expect(AggregateValueWireSchema.safeParse(wire).success).toBe(true);
        expect(toWireAggregateValue(fromWireAggregateValue(wire, LOOKUP))).toEqual(wire);
      }),
    );
  });
});

describe("reading a server response", () => {
  it("checks it and gives each group an id from its row and column paths", () => {
    const read = readGridAggregateResponse(
      {
        groups: [
          {
            path: [{ kind: "value", value: "North" }],
            columnPath: [{ kind: "value", value: "Q1" }],
            rowCount: 2,
            aggregates: [{ measure: "amount", aggregator: "sum", value: { kind: "decimal", value: "150.5" } }],
          },
          { path: [{ kind: "null" }], rowCount: 1, aggregates: [] },
        ],
        total: { rowCount: 3, aggregates: [{ measure: "amount", aggregator: "count", value: { kind: "count", value: 3 } }] },
      },
      LOOKUP,
    );
    expect(read.ok).toBe(true);
    if (read.ok) {
      expect(read.value.groups.map((group) => group.id)).toEqual(['["vNorth","vQ1"]', '["n"]']);
      expect(read.value.groups.at(1)?.columnPath).toEqual([]);
      const sum = read.value.groups.at(0)?.aggregates.at(0)?.value;
      expect(sum?.kind === "decimal" && sum.value.toString()).toBe("150.5");
      expect(read.value.total?.rowCount).toBe(3);
      expect(read.value.truncated).toBeNull();
    }
  });

  it("reads a response with no total", () => {
    const read = readGridAggregateResponse({ groups: [], total: null, truncated: { hiddenGroups: 2, hiddenRows: 9 } }, LOOKUP);
    expect(read.ok && read.value).toEqual({ groups: [], total: null, truncated: { hiddenGroups: 2, hiddenRows: 9 } });
  });

  it("refuses a malformed response, and says where", () => {
    const read = readGridAggregateResponse({ groups: [{ path: [], rowCount: -1, aggregates: [] }], total: null }, LOOKUP);
    expect(read.ok).toBe(false);
    if (!read.ok) {
      expect(read.issues.at(0)).toMatch(/^groups\.0\.rowCount: /);
    }
  });
});
