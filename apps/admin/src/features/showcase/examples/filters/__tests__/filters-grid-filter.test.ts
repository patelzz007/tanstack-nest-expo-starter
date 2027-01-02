// The filter-bar examples' query as the API's filter (#51): every operator of the catalogue as written and negated, a
// rule over two fields, groups, unfinished rules, and the two opposites the grid protocol has no way to say.
import type { GridFilterNode } from "@repo/contracts";
import { createFilterGroup, createFilterQuery, createFilterRule } from "@repo/ui/components/filters/filters-query";
import type { FilterValue } from "@repo/ui/components/filters/filters-types";
import { describe, expect, it } from "vite-plus/test";

import {
  compileFilterNode,
  compileFilterQuery,
  isUnfinished,
  type FilterFieldMap,
} from "@/features/showcase/examples/filters/filters-grid-filter";

const FIELDS: FilterFieldMap = new Map<string, readonly string[]>([
  ["role", ["role"]],
  ["staff", ["name", "email"]],
  ["account.seats", ["accountSeats"]],
]);

/** A rule on the role. */
function rule(operator: string, value?: FilterValue, negated?: boolean): ReturnType<typeof createFilterRule> {
  return createFilterRule({ id: "r", path: ["role"], operator, value, negated });
}

/** The server node a rule compiles to, or what it compiles to instead. */
function nodeOf(operator: string, value?: FilterValue, negated?: boolean): GridFilterNode | string {
  const compiled = compileFilterNode(rule(operator, value, negated), FIELDS);
  return compiled.kind === "node" ? compiled.node : compiled.kind;
}

/** Each operator, its value, whether it is negated, and the server node it compiles to. */
const OPERATORS: readonly (readonly [string, FilterValue | undefined, boolean, GridFilterNode])[] = [
  ["contains", "gin", false, { kind: "condition", field: "role", operator: "contains", value: "gin" }],
  ["contains", "gin", true, { kind: "condition", field: "role", operator: "notContains", value: "gin" }],
  ["not_contains", "gin", false, { kind: "condition", field: "role", operator: "notContains", value: "gin" }],
  ["not_contains", "gin", true, { kind: "condition", field: "role", operator: "contains", value: "gin" }],
  ["starts_with", "eng", false, { kind: "condition", field: "role", operator: "startsWith", value: "eng" }],
  ["ends_with", "eer", false, { kind: "condition", field: "role", operator: "endsWith", value: "eer" }],
  ["is", "Engineer", false, { kind: "condition", field: "role", operator: "eq", value: "Engineer" }],
  ["is", "Engineer", true, { kind: "condition", field: "role", operator: "neq", value: "Engineer" }],
  ["eq", 3, false, { kind: "condition", field: "role", operator: "eq", value: 3 }],
  ["eq", 3, true, { kind: "condition", field: "role", operator: "neq", value: 3 }],
  ["is_not", "Engineer", false, { kind: "condition", field: "role", operator: "neq", value: "Engineer" }],
  ["is_not", "Engineer", true, { kind: "condition", field: "role", operator: "eq", value: "Engineer" }],
  ["neq", true, false, { kind: "condition", field: "role", operator: "neq", value: true }],
  ["neq", 3, true, { kind: "condition", field: "role", operator: "eq", value: 3 }],
  ["gt", 3, false, { kind: "condition", field: "role", operator: "gt", value: 3 }],
  ["gt", 3, true, { kind: "condition", field: "role", operator: "lte", value: 3 }],
  ["gte", 3, false, { kind: "condition", field: "role", operator: "gte", value: 3 }],
  ["gte", 3, true, { kind: "condition", field: "role", operator: "lt", value: 3 }],
  ["lt", 3, false, { kind: "condition", field: "role", operator: "lt", value: 3 }],
  ["lt", 3, true, { kind: "condition", field: "role", operator: "gte", value: 3 }],
  ["lte", "2026-01-01", false, { kind: "condition", field: "role", operator: "lte", value: "2026-01-01" }],
  ["lte", 3, true, { kind: "condition", field: "role", operator: "gt", value: 3 }],
  ["is_any_of", ["a", 1], false, { kind: "condition", field: "role", operator: "in", values: ["a", 1] }],
  ["is_any_of", ["a"], true, { kind: "condition", field: "role", operator: "notIn", values: ["a"] }],
  ["is_none_of", ["a"], false, { kind: "condition", field: "role", operator: "notIn", values: ["a"] }],
  ["is_none_of", ["a"], true, { kind: "condition", field: "role", operator: "in", values: ["a"] }],
  ["between", [1, 10], false, { kind: "condition", field: "role", operator: "between", from: 1, to: 10 }],
  ["not_between", [1, 10], true, { kind: "condition", field: "role", operator: "between", from: 1, to: 10 }],
  ["empty", undefined, false, { kind: "condition", field: "role", operator: "isEmpty" }],
  ["empty", undefined, true, { kind: "condition", field: "role", operator: "isNotEmpty" }],
  ["not_empty", undefined, false, { kind: "condition", field: "role", operator: "isNotEmpty" }],
  ["not_empty", undefined, true, { kind: "condition", field: "role", operator: "isEmpty" }],
];

describe("a rule as the API's filter", () => {
  it.each(OPERATORS)("%s %j (negated: %s)", (operator, value, negated, expected): void => {
    expect(nodeOf(operator, value, negated)).toEqual(expected);
  });

  it("asks for a value outside a range as below its start or above its end", () => {
    const outside = {
      kind: "group",
      combinator: "or",
      children: [
        { kind: "condition", field: "role", operator: "lt", value: 1 },
        { kind: "condition", field: "role", operator: "gt", value: 10 },
      ],
    };

    expect(nodeOf("not_between", [1, 10])).toEqual(outside);
    expect(nodeOf("between", [1, 10], true)).toEqual(outside);
  });

  it("has no opposite of starts with or ends with to send", () => {
    expect(nodeOf("starts_with", "eng", true)).toBe("unsupported");
    expect(nodeOf("ends_with", "eer", true)).toBe("unsupported");
  });

  it("matches every row for an unfinished rule, a value it cannot send, an unknown operator or field", () => {
    expect(nodeOf("is")).toBe("all");
    expect(nodeOf("contains", "")).toBe("all");
    expect(nodeOf("is_any_of", [])).toBe("all");
    expect(nodeOf("between", [1, null])).toBe("all");
    expect(nodeOf("contains", ["gin"])).toBe("all");
    expect(nodeOf("is", ["Engineer"])).toBe("all");
    expect(nodeOf("gt", true)).toBe("all");
    expect(nodeOf("is_any_of", "Engineer")).toBe("all");
    expect(nodeOf("between", [1, true])).toBe("all");
    expect(nodeOf("not_between", ["a"])).toBe("all");
    expect(nodeOf("no_such_operator", "x")).toBe("all");
    const salary = createFilterRule({ id: "s", path: ["salary"], operator: "empty" });
    expect(compileFilterNode(salary, FIELDS).kind).toBe("all");
  });

  it("reads a rule over two fields as a match in either, and its absence as a miss in both", () => {
    const staff = (operator: string, negated?: boolean): GridFilterNode | string => {
      const compiled = compileFilterNode(createFilterRule({ id: "s", path: ["staff"], operator, value: "ada", negated }), FIELDS);
      return compiled.kind === "node" ? compiled.node : compiled.kind;
    };

    expect(staff("contains")).toEqual({
      kind: "group",
      combinator: "or",
      children: [
        { kind: "condition", field: "name", operator: "contains", value: "ada" },
        { kind: "condition", field: "email", operator: "contains", value: "ada" },
      ],
    });
    expect(staff("contains", true)).toEqual({
      kind: "group",
      combinator: "and",
      children: [
        { kind: "condition", field: "name", operator: "notContains", value: "ada" },
        { kind: "condition", field: "email", operator: "notContains", value: "ada" },
      ],
    });
  });
});

describe("a rule that needs nothing more", () => {
  it("is finished for an emptiness test, or a value with every slot filled", () => {
    expect(isUnfinished(rule("empty"))).toBe(false);
    expect(isUnfinished(rule("is", "a"))).toBe(false);
    expect(isUnfinished(rule("between", [1, 2]))).toBe(false);
    expect(isUnfinished(rule("between", [1, ""]))).toBe(true);
  });
});

describe("a query as the API's filter", () => {
  const designer = rule("is", "Designer");
  const engineer = rule("is", "Engineer");
  const seats = createFilterRule({ id: "n", path: ["account", "seats"], operator: "gte", value: 500 });

  it("keeps the query's groups, reads a single rule as a root group, and every row for an empty query", () => {
    expect(compileFilterQuery(createFilterQuery([designer, engineer], "or"), FIELDS)).toEqual({
      filter: {
        kind: "group",
        combinator: "or",
        children: [
          { kind: "condition", field: "role", operator: "eq", value: "Designer" },
          { kind: "condition", field: "role", operator: "eq", value: "Engineer" },
        ],
      },
      leftOut: 0,
    });
    expect(compileFilterQuery(createFilterQuery([seats]), FIELDS)).toEqual({
      filter: {
        kind: "group",
        combinator: "and",
        children: [{ kind: "condition", field: "accountSeats", operator: "gte", value: 500 }],
      },
      leftOut: 0,
    });
    expect(compileFilterQuery(createFilterQuery([]), FIELDS)).toEqual({ filter: null, leftOut: 0 });
  });

  it("nests a group, lets an empty group through, and matches all when an `or` has a child that does", () => {
    const nested = createFilterQuery([designer, createFilterGroup({ id: "g", combinator: "or", rules: [engineer, seats] })]);
    expect(compileFilterQuery(nested, FIELDS).filter?.children).toHaveLength(2);
    expect(compileFilterQuery(createFilterQuery([createFilterGroup({ id: "e" })]), FIELDS).filter).toBeNull();
    expect(compileFilterQuery(createFilterQuery([designer, rule("is")], "or"), FIELDS).filter).toBeNull();
  });

  it("leaves out a rule it cannot send, and counts it, however deep it sits", () => {
    const starts = rule("starts_with", "eng", true);
    const query = createFilterQuery([designer, createFilterGroup({ id: "g", combinator: "and", rules: [starts] })]);

    expect(compileFilterQuery(query, FIELDS)).toEqual({
      filter: {
        kind: "group",
        combinator: "and",
        children: [{ kind: "condition", field: "role", operator: "eq", value: "Designer" }],
      },
      leftOut: 1,
    });
    expect(compileFilterQuery(createFilterQuery([starts]), FIELDS)).toEqual({ filter: null, leftOut: 1 });
  });
});
