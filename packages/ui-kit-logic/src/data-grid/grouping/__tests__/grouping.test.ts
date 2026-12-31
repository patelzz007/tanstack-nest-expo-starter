import * as fc from "fast-check";
import { describe, expect, it } from "vite-plus/test";

import type { AggregationRequest } from "../../aggregation/aggregate";
import type { AggregateValue } from "../../aggregation/aggregate-value";
import { classifyMeasure, type GridMeasure } from "../../aggregation/measure";
import { GridDecimal } from "../../decimal/decimal";
import { flattenGroupTree } from "../flatten";
import {
  compareGroupKeys,
  compareGroupKeyText,
  GroupKeySchema,
  groupKeyToken,
  groupPathId,
  toGroupKey,
  type GroupKey,
  type GroupKeyOrder,
} from "../group-key";
import {
  DuplicateMeasureIdError,
  findAggregate,
  GROUPING_LIMITS,
  groupRows,
  type GroupingOptions,
  type GroupingResult,
  type GroupLevel,
  type GroupNode,
} from "../group-rows";

/** One order of the reference dataset. Expected results are worked out by hand in each test. */
interface Order {
  readonly region: string | null;
  readonly product: string;
  readonly amount: string | null;
}

/**
 * The reference dataset. By region: North rows 0, 2, 6 (10.10 + 20.20 + 4.9 = 35.2), South rows 1, 5, 7
 * (0.2 + 0.1 + blank = 0.3), the empty bucket row 4 (1), the null bucket row 3 (5). Grand total 41.5.
 * North by product: A rows 0, 6 (15), B row 2 (20.2). South: A row 5 (0.1), B rows 1, 7 (0.2).
 */
const ORDERS: readonly Order[] = [
  { region: "North", product: "A", amount: "10.10" },
  { region: "South", product: "B", amount: "0.2" },
  { region: "North", product: "B", amount: "20.20" },
  { region: null, product: "A", amount: "5" },
  { region: "", product: "A", amount: "1" },
  { region: "South", product: "A", amount: "0.1" },
  { region: "North", product: "A", amount: "4.9" },
  { region: "South", product: "B", amount: null },
];

const AMOUNT: GridMeasure<Order> = { id: "amount", kind: "decimal", read: (order) => order.amount };
const PRODUCTS: GridMeasure<Order> = { id: "products", kind: "category", read: (order) => order.product };
const BY_REGION: GroupLevel<Order> = { field: "region", key: (order) => order.region };
const BY_PRODUCT: GroupLevel<Order> = { field: "product", key: (order) => order.product };

/** An aggregate as comparable text. */
function show(value: AggregateValue | undefined): string {
  if (value === undefined) {
    return "missing";
  }
  switch (value.kind) {
    case "decimal":
      return value.value.toString();
    case "money":
      return value.value.toDecimalString();
    case "count":
      return `#${String(value.value)}`;
    case "error":
      return `error:${value.code}`;
    case "empty":
    case "division-by-zero":
      return value.kind;
  }
}

/** A key as text: the value, or `(empty)` and `(null)`. */
function label(key: GroupKey): string {
  return key.kind === "value" ? key.value : `(${key.kind})`;
}

/** Groups the reference dataset with `aggregations` of the amount. */
function group(
  levels: readonly GroupLevel<Order>[],
  aggregations: readonly AggregationRequest[],
  extra: Partial<GroupingOptions<Order>> = {},
): GroupingResult<Order> {
  return groupRows(ORDERS, { levels, measures: [{ measure: AMOUNT, aggregations }], ...extra });
}

/** `label=aggregate` for each group of a level. */
function summary(nodes: readonly GroupNode<Order>[], aggregator: string): string[] {
  return nodes.map((node) => `${label(node.key)}=${show(findAggregate(node.aggregates, "amount", aggregator))}`);
}

/** The decimal `text`. */
function decimal(text: string): GridDecimal {
  const parsed = GridDecimal.parse(text);
  if (!parsed.ok) {
    throw new Error(text);
  }
  return parsed.value;
}

describe("group keys", () => {
  it("gives missing and blank values buckets of their own", () => {
    expect(toGroupKey(null)).toEqual({ kind: "null" });
    expect(toGroupKey(undefined)).toEqual({ kind: "null" });
    expect(toGroupKey("  ")).toEqual({ kind: "empty" });
    expect(toGroupKey(1)).toEqual({ kind: "value", value: "1" });
    expect(toGroupKey(true)).toEqual({ kind: "value", value: "true" });
  });

  it("turns paths into stable, collision-free ids", () => {
    expect(groupKeyToken({ kind: "null" })).toBe("n");
    expect(groupKeyToken({ kind: "empty" })).toBe("e");
    expect(groupPathId([])).toBe("[]");
    expect(groupPathId([toGroupKey("North"), toGroupKey(null)])).toBe('["vNorth","n"]');
    expect(groupPathId([toGroupKey("n")])).not.toBe(groupPathId([toGroupKey(null)]));
  });

  it("checks a saved key", () => {
    expect(GroupKeySchema.safeParse({ kind: "value", value: "North" }).success).toBe(true);
    expect(GroupKeySchema.safeParse({ kind: "value", value: "" }).success).toBe(false);
  });

  it("compares numbers as numbers, numbers before text, and text by code unit", () => {
    expect(compareGroupKeyText("2", "10")).toBe(-1);
    expect(compareGroupKeyText("1.0", "1")).toBe(0);
    expect(compareGroupKeyText("9", "apple")).toBe(-1);
    expect(compareGroupKeyText("apple", "9")).toBe(1);
    expect(compareGroupKeyText("apple", "banana")).toBe(-1);
    expect(compareGroupKeyText("banana", "apple")).toBe(1);
    expect(compareGroupKeyText("apple", "apple")).toBe(0);
  });

  it("puts the null and empty buckets last or first, whatever the direction", () => {
    const order: GroupKeyOrder = { direction: "desc", nulls: "last" };
    const keys = [toGroupKey(null), toGroupKey("a"), toGroupKey(""), toGroupKey("b")];
    expect(keys.toSorted((left, right) => compareGroupKeys(left, right, order)).map(label)).toEqual([
      "b",
      "a",
      "(empty)",
      "(null)",
    ]);
    expect(
      keys.toSorted((left, right) => compareGroupKeys(left, right, { direction: "asc", nulls: "first" })).map(label),
    ).toEqual(["(null)", "(empty)", "a", "b"]);
  });
});

describe("groupRows on the reference dataset", () => {
  it("groups by key, values first, then the empty and null buckets, with counts and stable ids", () => {
    const result = group([BY_REGION], [{ aggregator: "sum" }]);
    expect(result.groups.map((node) => `${node.id}:${String(node.rowCount)}`)).toEqual([
      '["vNorth"]:3',
      '["vSouth"]:3',
      '["e"]:1',
      '["n"]:1',
    ]);
    expect(summary(result.groups, "sum")).toEqual(["North=35.2", "South=0.3", "(empty)=1", "(null)=5"]);
    expect(result.groups.at(0)?.rowIndexes).toEqual([0, 2, 6]);
    expect(result.groups.at(0)?.members.map((member) => member.row.amount)).toEqual(["10.10", "20.20", "4.9"]);
  });

  it("computes the grand total from every row", () => {
    const result = group([BY_REGION], [{ aggregator: "sum" }, { aggregator: "count" }]);
    expect(result.total.rowCount).toBe(8);
    expect(show(findAggregate(result.total.aggregates, "amount", "sum"))).toBe("41.5");
    expect(show(findAggregate(result.total.aggregates, "amount", "count"))).toBe("#7");
  });

  it("computes subtotals from source rows, never as an average of averages", () => {
    const result = group([BY_REGION, BY_PRODUCT], [{ aggregator: "average" }]);
    const north = result.groups.at(0);
    expect(show(findAggregate(north?.aggregates ?? [], "amount", "average"))).toBe("11.7333333333");
    expect(summary(north?.children ?? [], "average")).toEqual(["A=7.5", "B=20.2"]);
    expect(north?.children.at(0)?.id).toBe('["vNorth","vA"]');
    expect(north?.children.at(0)?.depth).toBe(1);
  });

  it("gives percentages of the grand total and of the parent", () => {
    const result = group(
      [BY_REGION, BY_PRODUCT],
      [
        { aggregator: "percentOfTotal", scale: 4 },
        { aggregator: "percentOfTotal", scale: 4, percentOf: "parent" },
      ],
    );
    const north = result.groups.at(0);
    expect(show(north?.aggregates.at(0)?.value)).toBe("0.8482");
    expect(show(north?.children.at(0)?.aggregates.at(1)?.value)).toBe("0.4261");
  });

  it("runs totals across siblings in their final order", () => {
    expect(summary(group([BY_REGION], [{ aggregator: "runningTotal" }]).groups, "runningTotal")).toEqual([
      "North=35.2",
      "South=35.5",
      "(empty)=36.5",
      "(null)=41.5",
    ]);
  });

  it("aggregates a category measure beside a numeric one", () => {
    const result = groupRows(ORDERS, {
      levels: [BY_REGION],
      measures: [
        { measure: AMOUNT, aggregations: [{ aggregator: "sum" }] },
        { measure: PRODUCTS, aggregations: [{ aggregator: "distinctCount" }] },
      ],
    });
    expect(show(findAggregate(result.groups.at(0)?.aggregates ?? [], "products", "distinctCount"))).toBe("#2");
    expect(findAggregate(result.total.aggregates, "products", "sum")).toBeUndefined();
  });

  it("reuses the cells a caller has already classified for these rows", () => {
    const classified = classifyMeasure(ORDERS, { kind: "decimal", read: (): string => "1" });
    const result = groupRows(ORDERS, {
      levels: [BY_REGION],
      measures: [{ measure: AMOUNT, aggregations: [{ aggregator: "sum" }], classified }],
    });
    expect(summary(result.groups, "sum")).toEqual(["North=3", "South=3", "(empty)=1", "(null)=1"]);
  });

  it("counts groups without any measure", () => {
    const result = groupRows(ORDERS, { levels: [BY_REGION] });
    expect(result.groups.map((node) => node.rowCount)).toEqual([3, 3, 1, 1]);
    expect(result.total.aggregates).toEqual([]);
  });

  it("with no levels, has the grand total only", () => {
    const result = group([], [{ aggregator: "sum" }]);
    expect(result.groups).toEqual([]);
    expect(show(result.total.aggregates.at(0)?.value)).toBe("41.5");
  });
});

describe("group order", () => {
  it("sorts by key descending, keeping the buckets last", () => {
    expect(
      summary(group([{ ...BY_REGION, sort: { by: "key", direction: "desc" } }], [{ aggregator: "sum" }]).groups, "sum"),
    ).toEqual(["South=0.3", "North=35.2", "(empty)=1", "(null)=5"]);
  });

  it("puts the buckets first when asked", () => {
    const result = group([{ ...BY_REGION, sort: { by: "key", nulls: "first" } }], [{ aggregator: "sum" }]);
    expect(result.groups.map((node) => label(node.key))).toEqual(["(null)", "(empty)", "North", "South"]);
  });

  it("sorts by an aggregate, either way", () => {
    const descending = group(
      [{ ...BY_REGION, sort: { by: "aggregate", measure: "amount", aggregator: "sum", direction: "desc" } }],
      [{ aggregator: "sum" }],
    );
    expect(summary(descending.groups, "sum")).toEqual(["North=35.2", "(null)=5", "(empty)=1", "South=0.3"]);
    const ascending = group(
      [{ ...BY_REGION, sort: { by: "aggregate", measure: "amount", aggregator: "sum" } }],
      [{ aggregator: "sum" }],
    );
    expect(summary(ascending.groups, "sum")).toEqual(["South=0.3", "(empty)=1", "(null)=5", "North=35.2"]);
  });

  it("breaks aggregate ties by key, then by first appearance", () => {
    const rows = [
      { key: "b", amount: "1" },
      { key: "1.0", amount: "1" },
      { key: "a", amount: "1" },
      { key: "1", amount: "1" },
    ];
    const result = groupRows(rows, {
      levels: [{ field: "key", key: (row) => row.key, sort: { by: "aggregate", measure: "n", aggregator: "sum" } }],
      measures: [{ measure: { id: "n", kind: "decimal", read: (row) => row.amount }, aggregations: [{ aggregator: "sum" }] }],
    });
    expect(result.groups.map((node) => label(node.key))).toEqual(["1.0", "1", "a", "b"]);
  });

  it("keeps first-seen order, and a custom comparison with first-seen ties", () => {
    expect(group([{ ...BY_REGION, sort: { by: "first-seen" } }], []).groups.map((node) => label(node.key))).toEqual([
      "North",
      "South",
      "(null)",
      "(empty)",
    ]);
    const tied = group([{ ...BY_REGION, sort: { by: "key", compare: (): number => 0 } }], []);
    expect(tied.groups.map((node) => label(node.key))).toEqual(["North", "South", "(empty)", "(null)"]);
  });

  it("falls back to key order, with a warning, for a sort on an aggregate it does not compute", () => {
    const result = group(
      [{ ...BY_REGION, sort: { by: "aggregate", measure: "amount", aggregator: "median" } }],
      [{ aggregator: "sum" }],
    );
    expect(result.groups.map((node) => label(node.key))).toEqual(["North", "South", "(empty)", "(null)"]);
    expect(result.warnings.map((warning) => warning.code)).toEqual(["unknown-sort-aggregate"]);
  });
});

describe("empty buckets and limits", () => {
  it("keeps buckets that must exist, with no rows and empty aggregates", () => {
    const result = group([{ ...BY_REGION, ensureKeys: ["East", "North"] }], [{ aggregator: "sum" }, { aggregator: "count" }]);
    const east = result.groups.at(0);
    expect(label(east?.key ?? { kind: "null" })).toBe("East");
    expect(east?.rowCount).toBe(0);
    expect(summary(result.groups, "sum")).toEqual(["East=empty", "North=35.2", "South=0.3", "(empty)=1", "(null)=5"]);
    expect(summary(result.groups, "count").at(0)).toBe("East=#0");
  });

  it("ignores levels past the limit, with a warning", () => {
    const levels = Array.from({ length: GROUPING_LIMITS.maxLevels + 2 }, () => BY_PRODUCT);
    const result = group(levels, []);
    expect(result.warnings.map((warning) => warning.code)).toEqual(["too-many-levels"]);
    let depth = 0;
    let node = result.groups.at(0);
    while (node !== undefined && node.children.length > 0) {
      depth += 1;
      node = node.children.at(0);
    }
    expect(depth).toBe(GROUPING_LIMITS.maxLevels - 1);
  });

  it("throws for two measures with one id", () => {
    expect(() =>
      groupRows(ORDERS, {
        levels: [BY_REGION],
        measures: [
          { measure: AMOUNT, aggregations: [] },
          { measure: AMOUNT, aggregations: [] },
        ],
      }),
    ).toThrow(DuplicateMeasureIdError);
  });
});

describe("having filters", () => {
  it("hides the groups whose aggregate fails, and counts what it hid", () => {
    const result = group([BY_REGION], [{ aggregator: "sum" }], {
      having: [{ measure: "amount", aggregator: "sum", operator: "gt", value: decimal("1") }],
    });
    expect(summary(result.groups, "sum")).toEqual(["North=35.2", "(null)=5"]);
    expect(result.hidden).toEqual({ groups: 2, rows: 4 });
    expect(show(findAggregate(result.total.aggregates, "amount", "sum"))).toBe("41.5");
  });

  it("filters the deepest level by default, and any level by depth", () => {
    const deepest = group([BY_REGION, BY_PRODUCT], [{ aggregator: "sum" }], {
      having: [{ measure: "amount", aggregator: "sum", operator: "gte", value: decimal("15") }],
    });
    expect(deepest.groups.map((node) => node.children.length)).toEqual([2, 0, 0, 0]);
    const top = group([BY_REGION, BY_PRODUCT], [{ aggregator: "sum" }], {
      having: [{ depth: 0, measure: "amount", aggregator: "sum", operator: "lt", value: decimal("1") }],
    });
    expect(summary(top.groups, "sum")).toEqual(["South=0.3"]);
  });

  it("compares with every operator, and fails what is not a number", () => {
    const counts = (operator: "eq" | "ne" | "lte"): string[] =>
      summary(
        group([{ ...BY_REGION, ensureKeys: ["East"] }], [{ aggregator: "sum" }], {
          having: [{ measure: "amount", aggregator: "sum", operator, value: decimal("5") }],
        }).groups,
        "sum",
      );
    expect(counts("eq")).toEqual(["(null)=5"]);
    expect(counts("ne")).toEqual(["North=35.2", "South=0.3", "(empty)=1"]);
    expect(counts("lte")).toEqual(["South=0.3", "(empty)=1", "(null)=5"]);
  });

  it("ignores a filter on an aggregate it does not compute, with a warning", () => {
    const result = group([BY_REGION], [{ aggregator: "sum" }], {
      having: [{ measure: "other", aggregator: "sum", operator: "gt", value: decimal("1") }],
    });
    expect(result.groups).toHaveLength(4);
    expect(result.warnings.map((warning) => warning.code)).toEqual(["unknown-having-aggregate"]);
  });
});

describe("expand and collapse", () => {
  it("lists headers and rows, and hides the lines under a collapsed group", () => {
    const result = group([BY_REGION, BY_PRODUCT], []);
    const lines = flattenGroupTree(result.groups, new Set(['["vSouth"]']));
    const text = lines.map((line) =>
      line.kind === "group"
        ? `${line.expanded ? "▾" : "▸"}${line.node.id}`
        : line.kind === "row"
          ? `  row ${String(line.rowIndex)}`
          : `Σ${line.node.id}`,
    );
    expect(text.slice(0, 6)).toEqual(['▾["vNorth"]', '▾["vNorth","vA"]', "  row 0", "  row 6", '▾["vNorth","vB"]', "  row 2"]);
    expect(text.slice(6)).toEqual(['▸["vSouth"]', '▾["e"]', '▾["e","vA"]', "  row 4", '▾["n"]', '▾["n","vA"]', "  row 3"]);
    const row = lines.at(2);
    expect(row?.kind === "row" && row.depth).toBe(2);
  });
});

describe("grouping properties", () => {
  const order = fc.record({
    region: fc.constantFrom("North", "South", "East", "", null),
    product: fc.constantFrom("A", "B"),
    amount: fc.oneof(
      {
        weight: 5,
        arbitrary: fc
          .bigInt({ min: -(10n ** 12n), max: 10n ** 12n })
          .map((units) => GridDecimal.fromScaledBigInt(units, 2).toString()),
      },
      { weight: 1, arbitrary: fc.constant(null) },
      { weight: 1, arbitrary: fc.constant("n/a") },
    ),
  });
  const options: GroupingOptions<Order> = {
    levels: [BY_REGION, BY_PRODUCT],
    measures: [{ measure: AMOUNT, aggregations: [{ aggregator: "sum" }, { aggregator: "count" }] }],
  };

  /** The exact sum of the `sum` aggregates of `nodes` that are numbers. */
  function sumOf(nodes: readonly GroupNode<Order>[]): GridDecimal {
    return nodes.reduce((total, node) => {
      const value = findAggregate(node.aggregates, "amount", "sum");
      return value?.kind === "decimal" ? total.plus(value.value) : total;
    }, GridDecimal.zero());
  }

  it("adds the group sums, at every level, up to the grand total, and the counts up to the rows", () => {
    fc.assert(
      fc.property(fc.array(order, { maxLength: 60 }), (rows) => {
        const result = groupRows(rows, options);
        const grand = findAggregate(result.total.aggregates, "amount", "sum");
        const grandSum = grand?.kind === "decimal" ? grand.value : GridDecimal.zero();
        expect(sumOf(result.groups).equals(grandSum)).toBe(true);
        expect(sumOf(result.groups.flatMap((node) => node.children)).equals(grandSum)).toBe(true);
        expect(result.groups.reduce((total, node) => total + node.rowCount, 0)).toBe(rows.length);
        for (const node of result.groups) {
          expect(node.children.reduce((total, child) => total + child.rowCount, 0)).toBe(node.rowCount);
        }
      }),
    );
  });

  it("gives the same groups, in the same order, with the same aggregates, whatever the input order", () => {
    fc.assert(
      fc.property(
        fc
          .array(order, { maxLength: 40 })
          .chain((rows) =>
            fc.tuple(fc.constant(rows), fc.shuffledSubarray(rows, { minLength: rows.length, maxLength: rows.length })),
          ),
        ([rows, shuffled]) => {
          const describeTree = (nodes: readonly GroupNode<Order>[]): string[] =>
            nodes.flatMap((node) => [
              `${node.id}:${String(node.rowCount)}:${node.aggregates.map((entry) => show(entry.value)).join(",")}`,
              ...describeTree(node.children),
            ]);
          expect(describeTree(groupRows(shuffled, options).groups)).toEqual(describeTree(groupRows(rows, options).groups));
        },
      ),
    );
  });
});
