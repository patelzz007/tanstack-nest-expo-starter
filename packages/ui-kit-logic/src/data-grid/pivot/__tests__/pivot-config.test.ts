import * as fc from "fast-check";
import { describe, expect, it } from "vite-plus/test";

import {
  emptyPivotConfig,
  migratePivotConfig,
  parsePivotConfigJson,
  PIVOT_CONFIG_VERSION,
  PIVOT_LIMITS,
  PivotConfigSchema,
  serializePivotConfig,
  type PivotConfigParseResult,
} from "../pivot-config";

/** The reason a read failed, or `ok`. */
function outcome(result: PivotConfigParseResult): string {
  return result.ok ? "ok" : result.error.reason;
}

const SALES_PIVOT = {
  version: 1,
  rows: [{ field: "region", sort: { by: "value", value: "revenue", aggregator: "sum", direction: "desc" } }],
  columns: [{ field: "quarter", ensureKeys: ["Q1", "Q2", "Q3", "Q4"] }],
  values: [{ id: "revenue", field: "amount", aggregations: ["sum", "average"], scale: 2, rounding: "half-up", label: "Revenue" }],
  filters: [{ field: "channel", exclude: [{ kind: "null" }] }],
  valueFilters: [{ value: "revenue", aggregator: "sum", operator: "gt", operand: "1000.50" }],
  maxColumns: 50,
  collapsed: { rows: ['["vNorth"]'] },
};

describe("the pivot configuration schema", () => {
  it("fills in every default", () => {
    expect(emptyPivotConfig()).toEqual({
      version: PIVOT_CONFIG_VERSION,
      rows: [],
      columns: [],
      values: [],
      filters: [],
      valueFilters: [],
      totals: { rows: true, columns: true, grand: true },
      maxColumns: PIVOT_LIMITS.defaultMaxColumns,
      collapsed: { rows: [], columns: [] },
    });
  });

  it("reads a full configuration, with dimension, value and filter defaults", () => {
    const result = migratePivotConfig(SALES_PIVOT);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.config.columns.at(0)?.sort).toEqual({ by: "key", direction: "asc", nulls: "last" });
      expect(result.config.values.at(0)?.percentOf).toBe("grand");
      expect(result.config.valueFilters.at(0)?.operand.toString()).toBe("1000.5");
      expect(result.config.filters.at(0)?.include).toBeUndefined();
      expect(result.config.collapsed).toEqual({ rows: ['["vNorth"]'], columns: [] });
    }
  });

  it("refuses duplicate value ids, a field in two dimensions, an aggregator twice and a filter key twice", () => {
    const duplicates = migratePivotConfig({
      version: 1,
      rows: [{ field: "region" }],
      columns: [{ field: "region" }],
      values: [
        { id: "v", field: "amount", aggregations: ["sum", "sum"] },
        { id: "v", field: "amount", aggregations: ["count"] },
      ],
      filters: [{ field: "channel", include: [{ kind: "empty" }], exclude: [{ kind: "empty" }] }],
    });
    expect(duplicates.ok).toBe(false);
    if (!duplicates.ok) {
      expect(duplicates.error.reason).toBe("invalid");
      expect(duplicates.error.issues).toEqual([
        'rows: The field "region" is used by more than one dimension.',
        'values: Two values share the id "v".',
        'values: The value "v" lists "sum" twice.',
        'filters: The filter on "channel" lists a key twice.',
      ]);
    }
  });

  it("refuses an operand that is not a decimal, and lists of more than the bounds", () => {
    const operand = migratePivotConfig({
      version: 1,
      valueFilters: [{ value: "v", aggregator: "sum", operator: "gt", operand: "lots" }],
    });
    expect(outcome(operand)).toBe("invalid");
    if (!operand.ok) {
      expect(operand.error.issues.at(0)).toContain('"lots" is not a decimal number (not-a-number)');
    }
    const values = Array.from({ length: PIVOT_LIMITS.maxValues + 1 }, (_, index) => ({
      id: `v${String(index)}`,
      field: "f",
      aggregations: ["sum"],
    }));
    expect(outcome(migratePivotConfig({ version: 1, values }))).toBe("invalid");
    expect(outcome(migratePivotConfig({ version: 1, maxColumns: 0 }))).toBe("invalid");
    expect(outcome(migratePivotConfig({ version: 1, values: [{ id: "v", field: "f", aggregations: ["constructor()"] }] }))).toBe(
      "invalid",
    );
  });

  it("refuses a version it cannot read, rather than misreading it", () => {
    expect(outcome(migratePivotConfig({ version: 2 }))).toBe("unsupported-version");
    expect(outcome(migratePivotConfig({ version: 0 }))).toBe("unsupported-version");
    expect(outcome(migratePivotConfig({ version: "1" }))).toBe("unsupported-version");
    const missing = migratePivotConfig({ rows: [] });
    expect(missing.ok ? [] : missing.error.issues).toEqual(["Found no version; this release reads version 1."]);
    const newer = migratePivotConfig({ version: 3 });
    expect(newer.ok ? [] : newer.error.issues).toEqual(["Found version 3; this release reads version 1."]);
  });

  it("reads JSON text, refuses text that is not JSON, and never pollutes a prototype", () => {
    expect(outcome(parsePivotConfigJson("{"))).toBe("invalid-json");
    const result = parsePivotConfigJson('{"version":1,"__proto__":{"polluted":true},"rows":[{"field":"a","__proto__":{"x":1}}]}');
    expect(result.ok).toBe(true);
    expect(Object.hasOwn(Object.prototype, "polluted")).toBe(false);
    if (result.ok) {
      expect(Object.keys(result.config.rows.at(0) ?? {})).toEqual(["field", "sort", "ensureKeys"]);
    }
  });

  it("survives a save and a read unchanged, decimals included", () => {
    const first = migratePivotConfig(SALES_PIVOT);
    expect(first.ok).toBe(true);
    if (first.ok) {
      const second = parsePivotConfigJson(serializePivotConfig(first.config));
      expect(second.ok && serializePivotConfig(second.config)).toBe(serializePivotConfig(first.config));
    }
  });

  it("survives a save and a read for any valid configuration", () => {
    const field = fc.constantFrom("region", "quarter", "product", "channel");
    const configuration = fc.record({
      version: fc.constant(1),
      rows: fc.uniqueArray(field, { maxLength: 2 }).map((fields) => fields.map((name) => ({ field: name }))),
      values: fc
        .uniqueArray(fc.constantFrom("a", "b", "c"), { maxLength: 3 })
        .map((ids) => ids.map((id) => ({ id, field: "amount", aggregations: ["sum"], percentOf: "row" }))),
      maxColumns: fc.integer({ min: 1, max: PIVOT_LIMITS.maxColumnsCeiling }),
      valueFilters: fc.array(
        fc.record({
          value: fc.constant("a"),
          aggregator: fc.constant("sum"),
          operator: fc.constantFrom("gt", "lte"),
          operand: fc.bigInt({ min: -(10n ** 20n), max: 10n ** 20n }).map((units) => `${units.toString()}.25`),
        }),
        { maxLength: 2 },
      ),
    });
    fc.assert(
      fc.property(configuration, (saved) => {
        const first = PivotConfigSchema.safeParse(saved);
        expect(first.success).toBe(true);
        if (first.success) {
          const again = parsePivotConfigJson(serializePivotConfig(first.data));
          expect(again.ok && serializePivotConfig(again.config)).toBe(serializePivotConfig(first.data));
        }
      }),
    );
  });
});
