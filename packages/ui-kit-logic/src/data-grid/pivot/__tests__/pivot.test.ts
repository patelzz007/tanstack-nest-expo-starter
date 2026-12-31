import * as fc from "fast-check";
import { describe, expect, it } from "vite-plus/test";

import type { AggregateValue } from "../../aggregation/aggregate-value";
import { createAggregatorRegistry } from "../../aggregation/registry";
import { GridDecimal } from "../../decimal/decimal";
import type { CurrencyUnit } from "../../money/currency";
import { DuplicatePivotFieldError, pivotRows, type PivotField, type PivotResult } from "../pivot";
import { PivotConfigSchema, type PivotConfig, type PivotConfigInput } from "../pivot-config";

const MYR: CurrencyUnit = { code: "MYR", exponent: 2 };

/** One sale of the reference dataset. */
interface Sale {
  readonly region: string | null;
  readonly quarter: string;
  readonly channel: string;
  readonly amount: string | null;
  readonly minor: number | null;
}

/**
 * The reference dataset, with the expected cross-tab of `amount` sums worked out by hand:
 *
 *            Q1      Q2     Q3    | total
 *   North   150.5   25.25   —     | 175.75
 *   South    10      —(1)  0.1    |  10.1
 *   (null)    —      5      —     |   5
 *   total   160.5   30.25  0.1    | 190.85
 *
 * South × Q2 holds one record whose amount is blank, so it is `empty` with a record count of 1.
 */
const SALES: readonly Sale[] = [
  { region: "North", quarter: "Q1", channel: "web", amount: "100.00", minor: 10_000 },
  { region: "North", quarter: "Q1", channel: "store", amount: "50.50", minor: 5050 },
  { region: "North", quarter: "Q2", channel: "web", amount: "25.25", minor: 2525 },
  { region: "South", quarter: "Q1", channel: "web", amount: "10.00", minor: 1000 },
  { region: "South", quarter: "Q3", channel: "store", amount: "0.10", minor: 10 },
  { region: null, quarter: "Q2", channel: "web", amount: "5", minor: 500 },
  { region: "South", quarter: "Q2", channel: "store", amount: null, minor: null },
];

const FIELDS: readonly PivotField<Sale>[] = [
  { id: "region", dimension: (sale) => sale.region },
  { id: "quarter", dimension: (sale) => sale.quarter },
  { id: "channel", dimension: (sale) => sale.channel, measure: { kind: "category", read: (sale) => sale.channel } },
  { id: "amount", measure: { kind: "decimal", read: (sale) => sale.amount } },
  { id: "revenue", measure: { kind: "money", unit: MYR, read: (sale) => sale.minor } },
];

const ROW = '["vNorth"]';
const SOUTH = '["vSouth"]';
const NULL_REGION = '["n"]';
const Q1 = '["vQ1"]';
const Q2 = '["vQ2"]';
const Q3 = '["vQ3"]';

/** A configuration from its written form. */
function config(input: Omit<PivotConfigInput, "version">): PivotConfig {
  return PivotConfigSchema.parse({ version: 1, ...input });
}

/** Pivots the reference dataset. */
function pivot(input: Omit<PivotConfigInput, "version">): PivotResult {
  return pivotRows(SALES, config(input), { fields: FIELDS });
}

/** The reference configuration: regions down, quarters across, the sum and count of the amount. */
const BASIC: Omit<PivotConfigInput, "version"> = {
  rows: [{ field: "region" }],
  columns: [{ field: "quarter" }],
  values: [{ id: "amt", field: "amount", aggregations: ["sum", "count"] }],
};

/** An aggregate as comparable text. */
function show(value: AggregateValue): string {
  switch (value.kind) {
    case "decimal":
      return value.value.toString();
    case "money":
      return `${value.value.toDecimalString()} ${value.value.unit.code}`;
    case "count":
      return `#${String(value.value)}`;
    case "error":
      return `error:${value.code}`;
    case "empty":
    case "division-by-zero":
      return value.kind;
  }
}

/** The text of one cell's aggregate. */
function at(result: PivotResult, rowId: string | null, columnId: string | null, value = "amt", aggregator = "sum"): string {
  return show(result.cell(rowId, columnId, value, aggregator).value);
}

/** The ids of an axis's leaves. */
function leafIds(result: PivotResult, axis: "rows" | "columns"): string[] {
  return result[axis].leaves.map((leaf) => leaf.id);
}

describe("pivotRows on the reference dataset", () => {
  const result = pivot(BASIC);

  it("puts the row and column keys in key order, the null bucket last", () => {
    expect(leafIds(result, "rows")).toEqual([ROW, SOUTH, NULL_REGION]);
    expect(leafIds(result, "columns")).toEqual([Q1, Q2, Q3]);
    expect(result.measures).toEqual([
      { value: "amt", aggregator: "sum", label: undefined },
      { value: "amt", aggregator: "count", label: undefined },
    ]);
  });

  it("aggregates every cell from its own records", () => {
    expect([at(result, ROW, Q1), at(result, ROW, Q2), at(result, ROW, Q3)]).toEqual(["150.5", "25.25", "empty"]);
    expect([at(result, SOUTH, Q1), at(result, SOUTH, Q2), at(result, SOUTH, Q3)]).toEqual(["10", "empty", "0.1"]);
    expect(at(result, NULL_REGION, Q2)).toBe("5");
    expect(result.cell(SOUTH, Q2, "amt", "sum").rowCount).toBe(1);
    expect(at(result, SOUTH, Q2, "amt", "count")).toBe("#0");
    expect(result.cell(ROW, Q3, "amt", "sum").rowCount).toBe(0);
  });

  it("gives row, column and grand totals from the records, not from the cells", () => {
    expect([at(result, ROW, null), at(result, SOUTH, null), at(result, NULL_REGION, null)]).toEqual(["175.75", "10.1", "5"]);
    expect([at(result, null, Q1), at(result, null, Q2), at(result, null, Q3)]).toEqual(["160.5", "30.25", "0.1"]);
    expect(at(result, null, null)).toBe("190.85");
    expect(result.count(null, null)).toBe(7);
    expect(result.counts).toEqual({ input: 7, filteredOut: 0, hiddenByValueFilter: 0, included: 7 });
    expect(result.truncation).toBeNull();
    expect(result.warnings).toEqual([]);
  });

  it("remembers a cell once computed", () => {
    expect(result.cell(ROW, Q1, "amt", "sum")).toBe(result.cell(ROW, Q1, "amt", "sum"));
  });

  it("gives an empty cell for an unknown row, column, value or aggregator", () => {
    expect(result.cell('["vEast"]', Q1, "amt", "sum")).toEqual({ value: { kind: "empty" }, rowCount: 0 });
    expect(result.count(ROW, '["vQ9"]')).toBe(0);
    expect(at(result, ROW, Q1, "other")).toBe("empty");
    expect(at(result, ROW, Q1, "amt", "median")).toBe("empty");
  });
});

describe("values", () => {
  it("shows several values, money in minor units and categories by count", () => {
    const result = pivot({
      ...BASIC,
      values: [
        { id: "rev", field: "revenue", aggregations: ["sum", "average"], label: "Revenue" },
        { id: "channels", field: "channel", aggregations: ["distinctCount"] },
      ],
    });
    expect(at(result, ROW, Q1, "rev", "sum")).toBe("150.50 MYR");
    expect(at(result, ROW, Q1, "rev", "average")).toBe("75.25 MYR");
    expect(at(result, ROW, null, "channels", "distinctCount")).toBe("#2");
    expect(result.measures.map((measure) => `${measure.value}.${measure.aggregator}`)).toEqual([
      "rev.sum",
      "rev.average",
      "channels.distinctCount",
    ]);
    expect(result.measures.at(0)?.label).toBe("Revenue");
  });

  it("divides a percentage of total by the grand, row or column total", () => {
    const percent = (percentOf: "grand" | "row" | "column"): PivotResult =>
      pivot({ ...BASIC, values: [{ id: "amt", field: "amount", aggregations: ["percentOfTotal"], scale: 4, percentOf }] });
    expect(at(percent("grand"), ROW, Q1, "amt", "percentOfTotal")).toBe("0.7886");
    expect(at(percent("row"), ROW, Q1, "amt", "percentOfTotal")).toBe("0.8563");
    expect(at(percent("column"), ROW, Q1, "amt", "percentOfTotal")).toBe("0.9377");
    expect(at(percent("row"), ROW, null, "amt", "percentOfTotal")).toBe("1");
  });

  it("runs totals across the columns of each row", () => {
    const result = pivot({ ...BASIC, values: [{ id: "amt", field: "amount", aggregations: ["runningTotal"] }] });
    const row = (rowId: string | null): string[] =>
      [Q1, Q2, Q3].map((column) => at(result, rowId, column, "amt", "runningTotal"));
    expect(row(ROW)).toEqual(["150.5", "175.75", "175.75"]);
    expect(row(SOUTH)).toEqual(["10", "10", "10.1"]);
    expect(row(null)).toEqual(["160.5", "190.75", "190.85"]);
    expect(at(result, ROW, null, "amt", "runningTotal")).toBe("175.75");
  });

  it("uses custom aggregators from the registry", () => {
    const registry = createAggregatorRegistry([
      { id: "records", accepts: "any", aggregate: (sample): AggregateValue => ({ kind: "count", value: sample.stats.rows }) },
    ]);
    const result = pivotRows(SALES, config({ ...BASIC, values: [{ id: "amt", field: "amount", aggregations: ["records"] }] }), {
      fields: FIELDS,
      registry,
    });
    expect(at(result, SOUTH, Q2, "amt", "records")).toBe("#1");
  });
});

describe("sorting, filtering and empty buckets", () => {
  it("sorts rows by a value's total and columns by key, descending", () => {
    const result = pivot({
      ...BASIC,
      rows: [{ field: "region", sort: { by: "value", value: "amt", aggregator: "sum", direction: "desc" } }],
      columns: [{ field: "quarter", sort: { by: "key", direction: "desc" } }],
    });
    expect(leafIds(result, "rows")).toEqual([ROW, SOUTH, NULL_REGION]);
    expect(leafIds(result, "columns")).toEqual([Q3, Q2, Q1]);
    const ascending = pivot({ ...BASIC, rows: [{ field: "region", sort: { by: "value", value: "amt", aggregator: "sum" } }] });
    expect(leafIds(ascending, "rows")).toEqual([NULL_REGION, SOUTH, ROW]);
    const firstSeen = pivot({ ...BASIC, columns: [{ field: "quarter", sort: { by: "first-seen" } }] });
    expect(leafIds(firstSeen, "columns")).toEqual([Q1, Q2, Q3]);
  });

  it("filters records by key, and counts what it removed", () => {
    const web = pivot({ ...BASIC, filters: [{ field: "channel", include: [{ kind: "value", value: "web" }] }] });
    expect(web.counts).toEqual({ input: 7, filteredOut: 3, hiddenByValueFilter: 0, included: 4 });
    expect(at(web, null, null)).toBe("140.25");
    const notNull = pivot({ ...BASIC, filters: [{ field: "region", exclude: [{ kind: "null" }] }] });
    expect(notNull.counts.filteredOut).toBe(1);
    expect(leafIds(notNull, "rows")).toEqual([ROW, SOUTH]);
  });

  it("hides row groups by a value filter, with their records, and counts them", () => {
    const result = pivot({ ...BASIC, valueFilters: [{ value: "amt", aggregator: "sum", operator: "gt", operand: "6" }] });
    expect(leafIds(result, "rows")).toEqual([ROW, SOUTH]);
    expect(result.counts).toEqual({ input: 7, filteredOut: 0, hiddenByValueFilter: 1, included: 6 });
    expect(at(result, null, Q2)).toBe("25.25");
  });

  it("filters any row level by depth", () => {
    const result = pivot({
      ...BASIC,
      rows: [{ field: "region" }, { field: "channel" }],
      valueFilters: [{ value: "amt", aggregator: "sum", operator: "gte", operand: "50", depth: 0 }],
    });
    expect(leafIds(result, "rows")).toEqual(['["vNorth","vstore"]', '["vNorth","vweb"]']);
    expect(result.counts.hiddenByValueFilter).toBe(4);
  });

  it("shows buckets that must exist, with empty cells", () => {
    const result = pivot({ ...BASIC, columns: [{ field: "quarter", ensureKeys: ["Q4"] }] });
    expect(leafIds(result, "columns")).toEqual([Q1, Q2, Q3, '["vQ4"]']);
    expect(result.cell(ROW, '["vQ4"]', "amt", "sum")).toEqual({ value: { kind: "empty" }, rowCount: 0 });
  });

  it("works with no dimensions at all: one grand cell", () => {
    const result = pivot({ values: [{ id: "amt", field: "amount", aggregations: ["sum"] }] });
    expect(result.rows).toEqual({ nodes: [], leaves: [] });
    expect(result.columns).toEqual({ nodes: [], leaves: [] });
    expect(at(result, null, null)).toBe("190.85");
  });
});

describe("expand and collapse", () => {
  it("draws a collapsed row group as a leaf with its subtotals", () => {
    const result = pivot({ ...BASIC, rows: [{ field: "region" }, { field: "channel" }], collapsed: { rows: [ROW] } });
    expect(leafIds(result, "rows")).toEqual([ROW, '["vSouth","vstore"]', '["vSouth","vweb"]', '["n","vweb"]']);
    expect(result.rows.nodes.at(0)?.collapsed).toBe(true);
    expect(at(result, ROW, Q1)).toBe("150.5");
  });

  it("collapses column groups, and runs totals across the columns of one depth", () => {
    const result = pivot({
      ...BASIC,
      columns: [{ field: "quarter" }, { field: "channel" }],
      values: [{ id: "amt", field: "amount", aggregations: ["sum", "runningTotal"] }],
      collapsed: { columns: [Q1] },
    });
    expect(leafIds(result, "columns")).toEqual([Q1, '["vQ2","vstore"]', '["vQ2","vweb"]', '["vQ3","vstore"]']);
    expect(at(result, ROW, '["vQ2","vweb"]', "amt", "runningTotal")).toBe("175.75");
    expect(at(result, ROW, Q2, "amt", "runningTotal")).toBe("175.75");
    expect(at(result, ROW, '["vQ1","vstore"]')).toBe("50.5");
  });
});

describe("the column limit", () => {
  it("shows the first columns, marks the rest as truncated, and still aggregates them per row", () => {
    const result = pivot({ ...BASIC, maxColumns: 2 });
    expect(leafIds(result, "columns")).toEqual([Q1, Q2]);
    expect(result.truncation).toEqual({ limit: 2, totalColumns: 3, shownColumns: 2, hiddenColumns: 1, hiddenRecords: 1 });
    expect(result.warnings.map((warning) => warning.code)).toEqual(["columns-truncated"]);
    expect(show(result.overflow(SOUTH, "amt", "sum").value)).toBe("0.1");
    expect(result.overflow(ROW, "amt", "sum")).toEqual({ value: { kind: "empty" }, rowCount: 0 });
    expect(show(result.overflow(null, "amt", "sum").value)).toBe("0.1");
    expect(at(result, SOUTH, null)).toBe("10.1");
  });
});

describe("what the pivot cannot use", () => {
  it("leaves out unknown fields, wrong field kinds and unregistered aggregators, with warnings", () => {
    const result = pivot({
      rows: [{ field: "region" }, { field: "nowhere" }, { field: "amount" }],
      columns: [{ field: "quarter", sort: { by: "value", value: "missing", aggregator: "sum" } }],
      values: [
        { id: "amt", field: "amount", aggregations: ["sum", "mode"] },
        { id: "bad", field: "region", aggregations: ["sum"] },
        { id: "gone", field: "ghost", aggregations: ["sum"] },
        { id: "unregistered", field: "amount", aggregations: ["mode"] },
      ],
      filters: [{ field: "ghost", exclude: [{ kind: "null" }] }],
      valueFilters: [
        { value: "bad", aggregator: "sum", operator: "gt", operand: "1" },
        { value: "amt", aggregator: "sum", operator: "gt", operand: "1", depth: 3 },
      ],
    });
    expect(result.warnings.map((warning) => warning.code)).toEqual([
      "unknown-aggregator",
      "not-a-measure",
      "unknown-field",
      "unknown-aggregator",
      "unknown-field",
      "not-a-dimension",
      "unknown-sort-value",
      "unknown-field",
      "unknown-value-filter",
      "unknown-value-filter",
    ]);
    expect(result.config.rows.map((dimension) => dimension.field)).toEqual(["region"]);
    expect(result.config.columns.at(0)?.sort).toEqual({ by: "key", direction: "asc", nulls: "last" });
    expect(result.config.values.map((value) => `${value.id}:${value.aggregations.join("+")}`)).toEqual(["amt:sum"]);
    expect(result.config.filters).toEqual([]);
    expect(result.config.valueFilters).toEqual([]);
    expect(at(result, ROW, Q1)).toBe("150.5");
  });

  it("keeps the record filters it can use in the applied configuration", () => {
    const result = pivot({ ...BASIC, filters: [{ field: "channel", exclude: [{ kind: "value", value: "store" }] }] });
    expect(result.config.filters).toEqual([{ field: "channel", exclude: [{ kind: "value", value: "store" }] }]);
  });

  it("ignores a value filter when there is no row dimension to filter", () => {
    const result = pivot({
      ...BASIC,
      rows: [],
      valueFilters: [{ value: "amt", aggregator: "sum", operator: "gt", operand: "1" }],
    });
    expect(result.warnings.map((warning) => warning.code)).toEqual(["unknown-value-filter"]);
  });

  it("throws for two fields with one id", () => {
    expect(() => pivotRows(SALES, config(BASIC), { fields: [...FIELDS, { id: "region" }] })).toThrow(DuplicatePivotFieldError);
  });
});

describe("pivot properties", () => {
  const sale = fc.record({
    region: fc.constantFrom("North", "South", "East", null),
    quarter: fc.constantFrom("Q1", "Q2", "Q3", "Q4", ""),
    channel: fc.constantFrom("web", "store"),
    amount: fc.oneof(
      {
        weight: 5,
        arbitrary: fc
          .bigInt({ min: -(10n ** 9n), max: 10n ** 9n })
          .map((units) => GridDecimal.fromScaledBigInt(units, 2).toString()),
      },
      { weight: 1, arbitrary: fc.constant(null) },
    ),
    minor: fc.constant(null),
  });
  const layout = fc.record({
    rows: fc.subarray(["region", "channel"]),
    columns: fc.subarray(["quarter"]),
    maxColumns: fc.integer({ min: 1, max: 6 }),
    collapse: fc.boolean(),
    exclude: fc.boolean(),
    threshold: fc.option(fc.constantFrom("-100", "0", "100"), { nil: undefined }),
  });

  it("never loses a record: the cells, the truncated columns and the filters account for every one", () => {
    fc.assert(
      fc.property(fc.array(sale, { maxLength: 50 }), layout, (rows, options) => {
        const result = pivotRows(
          rows,
          config({
            rows: options.rows.map((field) => ({ field })),
            columns: options.columns.map((field) => ({ field })),
            values: [{ id: "amt", field: "amount", aggregations: ["sum"] }],
            maxColumns: options.maxColumns,
            collapsed: { rows: options.collapse ? ['["vNorth"]'] : [] },
            filters: options.exclude ? [{ field: "channel", exclude: [{ kind: "value", value: "store" }] }] : [],
            valueFilters:
              options.threshold === undefined || options.rows.length === 0
                ? []
                : [{ value: "amt", aggregator: "sum", operator: "gte", operand: options.threshold }],
          }),
          { fields: FIELDS },
        );
        const rowIds: (string | null)[] = result.rows.leaves.length === 0 ? [null] : result.rows.leaves.map((leaf) => leaf.id);
        const columnIds: (string | null)[] =
          result.columns.leaves.length === 0 ? [null] : result.columns.leaves.map((leaf) => leaf.id);
        const inCells = rowIds.reduce(
          (total, rowId) => total + columnIds.reduce((sum, columnId) => sum + result.count(rowId, columnId), 0),
          0,
        );
        const truncated = result.truncation?.hiddenRecords ?? 0;
        expect(inCells + truncated + result.counts.filteredOut + result.counts.hiddenByValueFilter).toBe(rows.length);

        const amountOf = (value: AggregateValue): GridDecimal => (value.kind === "decimal" ? value.value : GridDecimal.zero());
        for (const rowId of rowIds) {
          const shown = columnIds.reduce(
            (total, columnId) => total.plus(amountOf(result.cell(rowId, columnId, "amt", "sum").value)),
            GridDecimal.zero(),
          );
          const withOverflow = columnIds.includes(null)
            ? shown
            : shown.plus(amountOf(result.overflow(rowId, "amt", "sum").value));
          expect(withOverflow.equals(amountOf(result.cell(rowId, null, "amt", "sum").value))).toBe(true);
        }
      }),
    );
  });
});
