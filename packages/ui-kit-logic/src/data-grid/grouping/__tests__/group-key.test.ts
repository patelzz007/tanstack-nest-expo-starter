import { describe, expect, it } from "vite-plus/test";

import { findAggregate, type AggregateEntry } from "../../aggregation/aggregate-value";
import { EMPTY_GROUP_KEY, groupKeyToken, groupPathId, NULL_GROUP_KEY, toGroupKey } from "../group-key";

describe("group keys", () => {
  it("puts no value in the null bucket, blank text in the empty one, and anything else by its text", () => {
    expect(toGroupKey(null)).toBe(NULL_GROUP_KEY);
    expect(toGroupKey(undefined)).toBe(NULL_GROUP_KEY);
    expect(toGroupKey("  ")).toBe(EMPTY_GROUP_KEY);
    expect(toGroupKey(12n)).toEqual({ kind: "value", value: "12" });
    expect(toGroupKey(false)).toEqual({ kind: "value", value: "false" });
  });

  it("names each key and each path by tokens that cannot clash", () => {
    expect([NULL_GROUP_KEY, EMPTY_GROUP_KEY, toGroupKey("n")].map(groupKeyToken)).toEqual(["n", "e", "vn"]);
    expect(groupPathId([])).toBe("[]");
    expect(groupPathId([toGroupKey("North"), NULL_GROUP_KEY])).toBe('["vNorth","n"]');
  });
});

describe("an aggregate in a list of entries", () => {
  it("is found by its measure and aggregator, or not at all", () => {
    const entries: readonly Pick<AggregateEntry, "measure" | "aggregator" | "value">[] = [
      { measure: "amount", aggregator: "sum", value: { kind: "count", value: 2 } },
    ];
    expect(findAggregate(entries, "amount", "sum")).toEqual({ kind: "count", value: 2 });
    expect(findAggregate(entries, "amount", "max")).toBeUndefined();
  });
});
