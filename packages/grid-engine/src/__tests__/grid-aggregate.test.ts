import type { GridGroupSort } from "@repo/contracts";
import { describe, expect, it } from "vite-plus/test";

import { NORTH_WON, SALE_ROWS, type Sale, SALES } from "../../test/analytics-rows.js";
import {
  aggregateOf,
  aggregatesOf,
  groupCondition,
  groupKeyOf,
  type GridAggregationPlan,
  type GridPercentBases,
  type GridMeasurePlan,
  type GridSortableGroup,
  partitionRows,
  planLevels,
  planMeasures,
  sumsOf,
  refuseUnlessValid,
  sortGroups,
  wireAggregates,
} from "../grid-aggregate.js";
import { defineGridCatalog, type GridFieldSpec } from "../grid-catalog.js";

const sum: GridAggregationPlan = { aggregator: "sum", scale: 2, rounding: "half-even" };

/** The catalog's field, which the tests know is there. */
function field(name: string): GridFieldSpec<Sale> {
  const spec = SALES.fields.get(name);
  if (spec === undefined) throw new Error(`No field ${name}`);
  return spec;
}

/** No base for a percentage of total: it divides by its own sum. */
const NO_BASES: GridPercentBases = { grand: new Map(), parent: new Map() };

/** The measure of a field, with these aggregations, weighed by `weightField` when given. */
function measure(
  name: string,
  aggregations: readonly GridAggregationPlan[] = [sum],
  weightField?: string,
): GridMeasurePlan<Sale> {
  const plan = planMeasures([{ id: name, field: name, aggregations, weightField }], SALES, "body.measures");
  if (!plan.ok) throw new Error(`No measure ${name}`);
  const [only] = plan.value;
  if (only === undefined) throw new Error(`No measure ${name}`);
  return only;
}

/** One aggregation of a field over some rows, as its wire value. */
function value(rows: readonly Sale[], name: string, aggregation: Partial<GridAggregationPlan> = {}): object {
  return aggregateOf(rows, measure(name), { ...sum, ...aggregation }, NO_BASES).value;
}

/** The groups of a field over the sample, each with its measures. */
function groupsBy(name: string, measures: readonly GridMeasurePlan<Sale>[] = []): GridSortableGroup<Sale>[] {
  return partitionRows(SALE_ROWS, field(name)).map((bucket) => ({
    bucket,
    aggregates: aggregatesOf(bucket.rows, measures, NO_BASES),
  }));
}

/** The keys of some groups in their order. */
function keys(groups: readonly GridSortableGroup<Sale>[]): string[] {
  return groups.map(({ bucket }): string => (bucket.key.kind === "value" ? bucket.key.value : "∅"));
}

describe("the allow-list of analytics", () => {
  it("plans the measures and levels it allows, and names every field it does not", () => {
    expect(planMeasures([{ id: "a", field: "amount", aggregations: [sum] }], SALES, "body.measures")).toMatchObject({
      ok: true,
      value: [{ id: "a", kind: { kind: "money", currency: "MYR" } }],
    });
    expect(
      planMeasures(
        [
          { id: "s", field: "status", aggregations: [sum] },
          { id: "x", field: "secret", aggregations: [sum] },
        ],
        SALES,
        "body.measures",
      ),
    ).toEqual({
      ok: false,
      errors: {
        "body.measures.0.aggregations": ["The column status holds no numbers, so it can only be counted"],
        "body.measures.1.field": ["No column secret can be aggregated"],
      },
    });
    expect(planLevels([{ field: "region" }], SALES, "body.levels")).toMatchObject({
      ok: true,
      value: [{ spec: field("region") }],
    });
    expect(planLevels([{ field: "amount" }], SALES, "body.levels")).toEqual({
      ok: false,
      errors: { "body.levels.0.field": ["No column amount can be grouped by"] },
    });
  });
});

describe("a request that is not valid", () => {
  it("fails with the problems of every part at once, and passes when there are none", () => {
    expect(() => refuseUnlessValid([{ ok: true, value: {} }])).not.toThrow();
    expect(() =>
      refuseUnlessValid([
        { ok: false, errors: { "body.a": ["One"] } },
        { ok: true, value: {} },
        { ok: false, errors: { "body.b": ["Two"] } },
      ]),
    ).toThrow(expect.objectContaining({ code: "VALIDATION_FAILED", fieldErrors: { "body.a": ["One"], "body.b": ["Two"] } }));
  });
});

describe("groups", () => {
  it("keys an empty cell, no value or empty text, as the empty group, and any other value by its text", () => {
    expect(groupKeyOf(null)).toEqual({ kind: "null" });
    expect(groupKeyOf("")).toEqual({ kind: "null" });
    expect(groupKeyOf(false)).toEqual({ kind: "value", value: "false" });
    expect(groupKeyOf(2.5)).toEqual({ kind: "value", value: "2.5" });
    expect(() => groupKeyOf("x".repeat(1001))).toThrow("longer than 1000");
  });

  it("matches a group's rows with isEmpty for the empty group, and eq with the value for the others", () => {
    expect(groupCondition(field("region"), null)).toEqual({ kind: "condition", field: "region", operator: "isEmpty" });
    expect(groupCondition(field("active"), true)).toEqual({ kind: "condition", field: "active", operator: "eq", value: true });
  });

  it("splits the rows by value, groups in the order their first row comes, rows in their order", () => {
    const buckets = partitionRows(SALE_ROWS, field("region"));
    expect(buckets.map(({ key }) => key)).toEqual([
      { kind: "value", value: "North" },
      { kind: "value", value: "South" },
      { kind: "value", value: "East" },
      { kind: "null" },
    ]);
    expect(buckets.map(({ value: held, rows }) => [held, rows.map(({ id }) => id)])).toEqual([
      ["North", ["s1", "s2"]],
      ["South", ["s3", "s7"]],
      ["East", ["s4"]],
      [null, ["s5", "s6"]],
    ]);
  });
});

describe("aggregates", () => {
  it("sums money in exact minor units and decimals in base ten", () => {
    expect(value(SALE_ROWS, "amount")).toEqual({ kind: "money", currency: "MYR", minor: "7566" });
    expect(value(SALE_ROWS.slice(0, 2), "score")).toEqual({ kind: "decimal", value: "0.3" });
  });

  it("averages money to a whole minor unit and decimals to their scale, rounding once", () => {
    const five = SALE_ROWS.slice(4, 6);
    expect(value(five, "amount", { aggregator: "average" })).toEqual({ kind: "money", currency: "MYR", minor: "8" });
    expect(value(five, "amount", { aggregator: "average", rounding: "toward-zero" })).toEqual({
      kind: "money",
      currency: "MYR",
      minor: "7",
    });
    expect(value(SALE_ROWS, "score", { aggregator: "average", scale: 3 })).toEqual({ kind: "decimal", value: "1.675" });
  });

  it("finds the least and the greatest value, skipping empty cells", () => {
    expect(value(SALE_ROWS, "score", { aggregator: "min" })).toEqual({ kind: "decimal", value: "0.1" });
    expect(value(SALE_ROWS, "score", { aggregator: "max" })).toEqual({ kind: "decimal", value: "3" });
    expect(value(SALE_ROWS, "amount", { aggregator: "min" })).toEqual({ kind: "money", currency: "MYR", minor: "1" });
  });

  it("counts values and different values, 0 for none, where the others are empty", () => {
    expect(value(SALE_ROWS, "score", { aggregator: "count" })).toEqual({ kind: "count", value: 6 });
    expect(value(SALE_ROWS, "score", { aggregator: "distinctCount" })).toEqual({ kind: "count", value: 5 });
    const none = SALE_ROWS.slice(2, 3);
    expect(value(none, "score", { aggregator: "count" })).toEqual({ kind: "count", value: 0 });
    expect(value(none, "score")).toEqual({ kind: "empty" });
    expect(value([], "amount", { aggregator: "average" })).toEqual({ kind: "empty" });
  });

  it("counts a field with no numbers, text, a choice, a date or a list, empty cells left out", () => {
    const count: GridAggregationPlan = { ...sum, aggregator: "count" };
    const distinct: GridAggregationPlan = { ...sum, aggregator: "distinctCount" };
    const counts = (name: string, rows: readonly Sale[] = SALE_ROWS): object[] =>
      aggregatesOf(rows, [measure(name, [count, distinct])], NO_BASES).map((entry) => entry.value);

    expect(counts("status")).toEqual([
      { kind: "count", value: 7 },
      { kind: "count", value: 3 },
    ]);
    // Two regions are empty, a missing one and empty text.
    expect(counts("region")).toEqual([
      { kind: "count", value: 5 },
      { kind: "count", value: 3 },
    ]);
    expect(counts("status", [])).toEqual([
      { kind: "count", value: 0 },
      { kind: "count", value: 0 },
    ]);

    interface Visit {
      readonly id: string;
      readonly day: string | null;
      readonly tags: readonly string[];
    }
    const visits = defineGridCatalog<Visit>(
      [
        { name: "id", kind: "text", nullable: false, sortable: true, read: (visit: Visit): string => visit.id },
        { name: "day", kind: "date", nullable: true, sortable: true, read: (visit: Visit): string | null => visit.day },
        {
          name: "tags",
          kind: "multi",
          nullable: false,
          sortable: false,
          read: (visit: Visit): string => visit.tags.join(", "),
          readList: (visit: Visit): readonly string[] => visit.tags,
        },
      ],
      { search: [], id: "id" },
    );
    const rows: readonly Visit[] = [
      { id: "v1", day: "2027-01-01", tags: ["new", "vip"] },
      { id: "v2", day: "2027-01-01", tags: ["vip"] },
      { id: "v3", day: null, tags: [] },
    ];
    const visitCounts = (name: string): object[] => {
      const plan = planMeasures([{ id: name, field: name, aggregations: [count, distinct] }], visits, "body.measures");
      if (!plan.ok) throw new Error(`No measure ${name}`);
      return aggregatesOf(rows, plan.value, NO_BASES).map((entry) => entry.value);
    };
    expect(visitCounts("day")).toEqual([
      { kind: "count", value: 2 },
      { kind: "count", value: 1 },
    ]);
    // Each value of a list counts.
    expect(visitCounts("tags")).toEqual([
      { kind: "count", value: 3 },
      { kind: "count", value: 2 },
    ]);
  });

  it("gives a percentage of total with no base as the rows' share of their own sum", () => {
    expect(value(SALE_ROWS, "amount", { aggregator: "percentOfTotal" })).toEqual({ kind: "decimal", value: "1" });
  });

  it("sums the number measures only, as the bases of a percentage", () => {
    const counted = measure("status", [{ ...sum, aggregator: "count" }]);
    expect([...sumsOf(SALE_ROWS, [counted, measure("amount")])].map(([id, total]) => [id, total.toWire()])).toEqual([
      ["amount", "7566"],
    ]);
  });

  it("answers a sum of a field with no numbers, in a plan made by hand, with an error value", () => {
    const byHand: GridMeasurePlan<Sale> = { id: "status", spec: field("status"), kind: null, aggregations: [sum], weight: null };
    expect(aggregatesOf(SALE_ROWS, [byHand], NO_BASES).map((entry) => entry.value)).toEqual([
      { kind: "error", code: "aggregator-failed", message: "status holds no numbers, so it can only be counted" },
    ]);
  });

  it("answers an aggregator it lacks, and money with a fraction of a sen, with error values", () => {
    expect(value(SALE_ROWS, "amount", { aggregator: "mode" })).toEqual({
      kind: "error",
      code: "unknown-aggregator",
      message: "The server does not compute mode",
    });
    const fraction: Sale = { id: "f", region: "North", status: "won", amount: 1.5, score: 0, active: true, quarter: 1 };
    expect(value([fraction], "amount")).toEqual({
      kind: "error",
      code: "aggregator-failed",
      message: "amount holds a fraction of a minor unit",
    });
  });

  it("takes the median: the middle value, or the two middle ones' average rounded, money to a whole sen", () => {
    expect(value(SALE_ROWS, "amount", { aggregator: "median" })).toEqual({ kind: "money", currency: "MYR", minor: "50" });
    expect(value(SALE_ROWS.slice(0, 6), "amount", { aggregator: "median" })).toEqual({
      kind: "money",
      currency: "MYR",
      minor: "525",
    });
    expect(value(SALE_ROWS, "score", { aggregator: "median" })).toEqual({ kind: "decimal", value: "1.88" });
    expect(value(SALE_ROWS.slice(2, 3), "score", { aggregator: "median" })).toEqual({ kind: "empty" });
  });

  it("weighs each value by its row's weight, leaving out a row missing either, and rounds once", () => {
    const weighted: GridAggregationPlan = { ...sum, aggregator: "weightedAverage" };
    const of = (rows: readonly Sale[], name: string): object =>
      aggregateOf(rows, measure(name, [weighted], "quarter"), weighted, NO_BASES).value;
    expect(of(SALE_ROWS, "amount")).toEqual({ kind: "money", currency: "MYR", minor: "536" });
    expect(of(SALE_ROWS, "score")).toEqual({ kind: "decimal", value: "2.28" });
    expect(aggregateOf(SALE_ROWS, measure("amount", [weighted], "score"), weighted, NO_BASES).value).toEqual({
      kind: "money",
      currency: "MYR",
      minor: "72",
    });
    expect(of(SALE_ROWS.slice(2, 3), "score")).toEqual({ kind: "empty" });
    expect(of([{ ...NORTH_WON, quarter: 0 }], "amount")).toEqual({ kind: "division-by-zero" });
    expect(aggregateOf(SALE_ROWS, measure("amount", [weighted]), weighted, NO_BASES).value).toEqual({
      kind: "error",
      code: "aggregator-failed",
      message: "A weighted average of amount needs the column that weighs each row",
    });
  });

  it("weighs only by a number or money field the catalog has", () => {
    const weighted: GridAggregationPlan = { ...sum, aggregator: "weightedAverage" };
    const plan = planMeasures(
      [
        { id: "a", field: "amount", aggregations: [weighted], weightField: "status" },
        { id: "b", field: "amount", aggregations: [weighted], weightField: "region" },
        { id: "c", field: "amount", aggregations: [weighted], weightField: "secret" },
      ],
      SALES,
      "body.measures",
    );
    expect(plan).toEqual({
      ok: false,
      errors: {
        "body.measures.0.weightField": ["No column status can weigh a weighted average"],
        "body.measures.1.weightField": ["No column region can weigh a weighted average"],
        "body.measures.2.weightField": ["No column secret can weigh a weighted average"],
      },
    });
  });

  it("gives every aggregation of every measure, and their wire entries", () => {
    const aggregates = aggregatesOf(
      SALE_ROWS.slice(0, 1),
      [measure("amount"), measure("score", [{ ...sum, aggregator: "max" }])],
      NO_BASES,
    );
    expect(wireAggregates(aggregates)).toEqual([
      { measure: "amount", aggregator: "sum", value: { kind: "money", currency: "MYR", minor: "1000" } },
      { measure: "score", aggregator: "max", value: { kind: "decimal", value: "0.1" } },
    ]);
  });
});

/** By key, in a direction, the empty group first or last. */
function byKey(direction: "asc" | "desc", nulls: "first" | "last"): GridGroupSort[] {
  return [{ by: "key", direction, nulls }];
}

/** By the amount's sum, in a direction. */
function bySum(direction: "asc" | "desc"): GridGroupSort[] {
  return [{ by: "aggregate", measure: "amount", aggregator: "sum", direction, nulls: "last" }];
}

/** By the score's greatest value, descending, then by row count. */
function byMax(nulls: "first" | "last"): GridGroupSort[] {
  return [
    { by: "aggregate", measure: "score", aggregator: "max", direction: "desc", nulls },
    { by: "rowCount", direction: "asc" },
  ];
}

describe("the order of a level's groups", () => {
  it("goes by key ascending, empty last, when nothing else orders it", () => {
    expect(keys(sortGroups(groupsBy("region"), [], field("region")))).toEqual(["East", "North", "South", "∅"]);
  });

  it("puts the empty group first or last whatever the direction", () => {
    expect(keys(sortGroups(groupsBy("region"), byKey("desc", "first"), field("region")))).toEqual([
      "∅",
      "South",
      "North",
      "East",
    ]);
    expect(keys(sortGroups(groupsBy("region"), byKey("desc", "last"), field("region")))).toEqual(["South", "North", "East", "∅"]);
  });

  it("orders numbers as numbers and text as a person reads it, telling capitals apart only to break a tie", () => {
    expect(keys(sortGroups(groupsBy("quarter"), [], field("quarter")))).toEqual(["1", "2", "10"]);
    expect(keys(sortGroups(groupsBy("active"), byKey("desc", "last"), field("active")))).toEqual(["true", "false"]);
    const cased = ["b", "B", "a"].map((region: string, index: number) => ({ ...NORTH_WON, id: String(index), region }));
    const groups = partitionRows(cased, field("region")).map((bucket) => ({ bucket, aggregates: [] }));
    expect(keys(sortGroups(groups, [], field("region")))).toEqual(["a", "B", "b"]);
    const reversed = partitionRows(cased.toReversed(), field("region")).map((bucket) => ({ bucket, aggregates: [] }));
    expect(keys(sortGroups(reversed, [], field("region")))).toEqual(["a", "B", "b"]);
  });

  it("orders by row count, then key", () => {
    expect(keys(sortGroups(groupsBy("status"), [{ by: "rowCount", direction: "desc" }], field("status")))).toEqual([
      "won",
      "lost",
      "open",
    ]);
    expect(keys(sortGroups(groupsBy("status"), [{ by: "rowCount", direction: "asc" }], field("status")))).toEqual([
      "lost",
      "open",
      "won",
    ]);
  });

  it("orders by an aggregate, several keys deep, groups with an empty aggregate first or last", () => {
    const measures = [measure("amount"), measure("score", [{ ...sum, aggregator: "max" }])];
    expect(keys(sortGroups(groupsBy("region", measures), bySum("desc"), field("region")))).toEqual([
      "South",
      "North",
      "East",
      "∅",
    ]);
    expect(keys(sortGroups(groupsBy("region", measures), bySum("asc"), field("region")))).toEqual([
      "∅",
      "East",
      "North",
      "South",
    ]);

    const rows = [...SALE_ROWS, { ...NORTH_WON, id: "w", region: "West", score: null }];
    const groups = partitionRows(rows, field("region")).map((bucket) => ({
      bucket,
      aggregates: aggregatesOf(bucket.rows, measures, NO_BASES),
    }));
    expect(keys(sortGroups(groups, byMax("first"), field("region")))).toEqual(["West", "∅", "South", "East", "North"]);
    expect(keys(sortGroups(groups, byMax("last"), field("region")))).toEqual(["∅", "South", "East", "North", "West"]);
    const unknown: GridGroupSort[] = [{ by: "aggregate", measure: "none", aggregator: "sum", direction: "asc", nulls: "last" }];
    expect(keys(sortGroups(groups, unknown, field("region")))).toEqual(["East", "North", "South", "West", "∅"]);
  });
});
