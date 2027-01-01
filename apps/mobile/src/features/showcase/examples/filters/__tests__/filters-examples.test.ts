import { createFilterGroup, createFilterQuery, createFilterRule, type FilterCondition } from "@repo/ui-kit-logic";

import { staffConditionOf, staffFilterOf } from "../filters-7";
import { validateDomain } from "../filters-9";
import { scalarText } from "../filters-sample";

function condition(field: string, operator: string, values: FilterCondition["values"], negated = false): FilterCondition {
  return { path: [field], field, operator, values, negated };
}

describe("scalarText", () => {
  it("reads scalars as text and leaves out no value and dates", () => {
    expect(scalarText("todo")).toBe("todo");
    expect(scalarText(4)).toBe("4");
    expect(scalarText(true)).toBe("true");
    expect(scalarText(null)).toBe("");
    expect(scalarText(undefined)).toBe("");
    expect(scalarText({ date: "2026-11-15" })).toBe("");
  });
});

describe("staffConditionOf", () => {
  it.each([
    ["name", "contains", ["love"], false, { operator: "contains", value: "love" }],
    ["name", "contains", ["love"], true, { operator: "notContains", value: "love" }],
    ["name", "not_contains", ["hopper"], false, { operator: "notContains", value: "hopper" }],
    ["team", "is_any_of", ["platform", "growth"], false, { operator: "in", values: ["platform", "growth"] }],
    ["team", "has_any_of", ["design"], true, { operator: "notIn", values: ["design"] }],
    ["team", "is_none_of", ["design"], false, { operator: "notIn", values: ["design"] }],
    ["team", "has_none_of", ["platform"], true, { operator: "in", values: ["platform"] }],
    ["years", "gt", [5], false, { operator: "gt", value: 5 }],
    ["years", "gt", [5], true, { operator: "lte", value: 5 }],
    ["years", "gte", [6], false, { operator: "gte", value: 6 }],
    ["years", "lt", [6], false, { operator: "lt", value: 6 }],
    ["years", "lte", [6], false, { operator: "lte", value: 6 }],
    ["years", "eq", [6], false, { operator: "eq", value: 6 }],
    ["years", "eq", [6], true, { operator: "neq", value: 6 }],
    ["years", "between", [2, 5], false, { operator: "between", from: 2, to: 5 }],
  ] satisfies [string, string, FilterCondition["values"], boolean, object][])(
    "%s %s %j (negated: %s) is the wire condition %j",
    (field, operator, values, negated, wire) => {
      expect(staffConditionOf(condition(field, operator, values, negated))).toEqual({ kind: "condition", field, ...wire });
    },
  );

  it("turns a negated range into below it or above it", () => {
    expect(staffConditionOf(condition("years", "between", [2, 5], true))).toEqual({
      kind: "group",
      combinator: "or",
      children: [
        { kind: "condition", field: "years", operator: "lt", value: 2 },
        { kind: "condition", field: "years", operator: "gt", value: 5 },
      ],
    });
  });

  it("leaves out an operator these fields do not offer, and an empty text", () => {
    expect(staffConditionOf(condition("years", "starts_with", ["x"]))).toBeNull();
    expect(staffConditionOf(condition("name", "contains", [null]))).toBeNull();
  });
});

describe("staffFilterOf", () => {
  it("joins every complete rule, at any depth, with and; or is null with none", () => {
    const query = createFilterQuery([
      createFilterRule({ id: "team", path: ["team"], operator: "has_any_of", value: ["platform"] }),
      createFilterGroup({ id: "g", rules: [createFilterRule({ id: "years", path: ["years"], operator: "gt", value: 8 })] }),
      createFilterRule({ id: "odd", path: ["years"], operator: "starts_with", value: "1" }),
    ]);
    expect(staffFilterOf(query)).toEqual({
      kind: "group",
      combinator: "and",
      children: [
        { kind: "condition", field: "team", operator: "in", values: ["platform"] },
        { kind: "condition", field: "years", operator: "gt", value: 8 },
      ],
    });
    expect(staffFilterOf(createFilterQuery())).toBeNull();
  });
});

describe("validateDomain", () => {
  it("accepts a domain or nothing, and says why it refuses anything else", () => {
    expect(validateDomain("example.com")).toBeNull();
    expect(validateDomain("@Mail.Example.co")).toBeNull();
    expect(validateDomain(undefined)).toBeNull();
    expect(validateDomain("not a domain")).toBe("Enter a domain, like example.com");
  });
});
