import { describe, expect, it } from "vite-plus/test";

import {
  AggregateValueWireSchema,
  AggregationRequestSchema,
  CurrencyCodeSchema,
  DecimalWireSchema,
  GRID_AGGREGATE_LIMITS,
  GRID_DECIMAL_MAX_SCALE,
  GRID_GROUP_KEY_MAX_LENGTH,
  GridAggregateRequestSchema,
  GridAggregateResponseSchema,
  GroupKeySchema,
  IntegerWireSchema,
} from "../grid.js";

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

  it("reads a response with its defaults, and refuses floats in it", () => {
    const response = GridAggregateResponseSchema.parse({ groups: [], total: null });
    expect(response.truncated).toBeNull();
    const group = { path: [{ kind: "value", value: "North" }], rowCount: 1, aggregates: [] };
    expect(GridAggregateResponseSchema.parse({ groups: [group], total: null }).groups.at(0)?.columnPath).toEqual([]);
    const float = { measure: "a", aggregator: "sum", value: { kind: "decimal", value: 1.5 } };
    expect(GridAggregateResponseSchema.safeParse({ groups: [], total: { rowCount: 1, aggregates: [float] } }).success).toBe(
      false,
    );
  });
});

describe("the sub-schemas the grid shares", () => {
  it("bounds group keys, aggregation scales and currency codes", () => {
    expect(GroupKeySchema.safeParse({ kind: "value", value: "x".repeat(GRID_GROUP_KEY_MAX_LENGTH) }).success).toBe(true);
    expect(GroupKeySchema.safeParse({ kind: "value", value: "x".repeat(GRID_GROUP_KEY_MAX_LENGTH + 1) }).success).toBe(false);
    expect(AggregationRequestSchema.safeParse({ aggregator: "sum", scale: GRID_DECIMAL_MAX_SCALE }).success).toBe(true);
    expect(AggregationRequestSchema.safeParse({ aggregator: "sum", scale: GRID_DECIMAL_MAX_SCALE + 1 }).success).toBe(false);
    expect(AggregationRequestSchema.safeParse({ aggregator: "1sum" }).success).toBe(false);
    expect(CurrencyCodeSchema.safeParse("MYR").success).toBe(true);
    expect(CurrencyCodeSchema.safeParse("myr").success).toBe(false);
  });
});
