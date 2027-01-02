import type { GridFilterCondition, GridFilterGroup, GridMatch } from "@repo/contracts";
import { describe, expect, it } from "vite-plus/test";

import { only, ROWS, type Row, SAMPLE } from "../../test/grid-rows.js";
import { allOf, type GridPredicate, MATCH_ALL, translateMatch } from "../grid-predicate.js";
import { compilePredicate } from "../in-memory-grid.js";

/** The ids of the sample rows that a match matches. */
function idsMatching(match: GridMatch): string[] {
  const translation = translateMatch(match, ROWS, "body");
  if (!translation.ok) throw new Error(JSON.stringify(translation.errors));
  const test = compilePredicate(translation.value, ROWS);

  return SAMPLE.filter(test).map(({ id }: Row): string => id);
}

/** The ids of the sample rows that one condition matches. */
const matching = (condition: GridFilterCondition): string[] => idsMatching({ filter: only(condition), search: "" });

/** The field errors of a match that does not translate. */
function errorsOf(match: GridMatch): Record<string, string[]> {
  const translation = translateMatch(match, ROWS, "body");
  if (translation.ok) throw new Error("It translated");
  return translation.errors;
}

describe("translating a filter", () => {
  it.each<[string, GridFilterCondition, string[]]>([
    ["eq on text, with capitals", { kind: "condition", field: "name", operator: "eq", value: "beta" }, ["b"]],
    ["eq on a number", { kind: "condition", field: "amount", operator: "eq", value: 20 }, ["b", "c"]],
    ["eq on a boolean", { kind: "condition", field: "active", operator: "eq", value: true }, ["a", "c", "e"]],
    ["neq, which keeps empty values", { kind: "condition", field: "flag", operator: "neq", value: true }, ["b", "c", "e", "f"]],
    [
      "neq on a field that is never empty",
      { kind: "condition", field: "amount", operator: "neq", value: 20 },
      ["a", "d", "e", "f"],
    ],
    ["lt", { kind: "condition", field: "amount", operator: "lt", value: 10 }, ["d", "e"]],
    ["lte", { kind: "condition", field: "amount", operator: "lte", value: 10 }, ["a", "d", "e"]],
    ["gt, which skips empty values", { kind: "condition", field: "score", operator: "gt", value: 5 }, ["c", "f"]],
    ["gte on an instant", { kind: "condition", field: "at", operator: "gte", value: 5000 }, ["e", "f"]],
    [
      "between, both ends included",
      { kind: "condition", field: "at", operator: "between", from: 2000, to: 4000 },
      ["b", "c", "d"],
    ],
    [
      "contains, without regard to capitals",
      { kind: "condition", field: "name", operator: "contains", value: "GAMMA" },
      ["c", "d"],
    ],
    [
      "notContains, which keeps empty values",
      { kind: "condition", field: "nick", operator: "notContains", value: "e" },
      ["a", "b", "c"],
    ],
    ["startsWith", { kind: "condition", field: "name", operator: "startsWith", value: "g" }, ["c", "d"]],
    ["endsWith", { kind: "condition", field: "nick", operator: "endsWith", value: "E" }, ["d", "e"]],
    ["in on text", { kind: "condition", field: "id", operator: "in", values: ["a", "f", "z"] }, ["a", "f"]],
    ["in on a number", { kind: "condition", field: "score", operator: "in", values: [1, 9] }, ["e", "f"]],
    [
      "notIn, which keeps empty values",
      { kind: "condition", field: "score", operator: "notIn", values: [1, 9] },
      ["a", "b", "c", "d"],
    ],
    [
      "notIn on a field that is never empty",
      { kind: "condition", field: "id", operator: "notIn", values: ["a"] },
      ["b", "c", "d", "e", "f"],
    ],
    ["isEmpty on nullable text: missing or blank", { kind: "condition", field: "nick", operator: "isEmpty" }, ["b", "c"]],
    ["isNotEmpty on nullable text", { kind: "condition", field: "nick", operator: "isNotEmpty" }, ["a", "d", "e", "f"]],
    ["isEmpty on text that is never missing", { kind: "condition", field: "name", operator: "isEmpty" }, []],
    ["isEmpty on a nullable number", { kind: "condition", field: "score", operator: "isEmpty" }, ["b", "d"]],
    ["isNotEmpty on a nullable boolean", { kind: "condition", field: "flag", operator: "isNotEmpty" }, ["a", "c", "d", "f"]],
  ])("%s", (_name, condition, ids) => {
    expect(matching(condition)).toEqual(ids);
  });

  it("joins conditions with and, or and nested groups", () => {
    const filter: GridFilterGroup = {
      kind: "group",
      combinator: "or",
      children: [
        {
          kind: "group",
          combinator: "and",
          children: [
            { kind: "condition", field: "active", operator: "eq", value: true },
            { kind: "condition", field: "amount", operator: "gt", value: 10 },
          ],
        },
        {
          kind: "group",
          combinator: "and",
          children: [
            { kind: "condition", field: "active", operator: "eq", value: false },
            { kind: "condition", field: "at", operator: "gte", value: 6000 },
          ],
        },
      ],
    };

    expect(idsMatching({ filter, search: "" })).toEqual(["c", "f"]);
  });

  it("searches every search field for the text, without regard to capitals or the spaces around it", () => {
    expect(idsMatching({ filter: null, search: "  EE " })).toEqual(["d", "e"]);
    expect(idsMatching({ filter: null, search: "   " })).toEqual(["a", "b", "c", "d", "e", "f"]);
    expect(
      idsMatching({ filter: only({ kind: "condition", field: "active", operator: "eq", value: true }), search: "a" }),
    ).toEqual(["a", "c", "e"]);
  });

  it("refuses a field outside the allow-list, by the field of the request it came from", () => {
    const filter: GridFilterGroup = {
      kind: "group",
      combinator: "and",
      children: [
        { kind: "condition", field: "secret", operator: "eq", value: "x" },
        { kind: "group", combinator: "or", children: [{ kind: "condition", field: "toString", operator: "isEmpty" }] },
      ],
    };

    expect(errorsOf({ filter, search: "" })).toEqual({
      "body.filter.children.0.field": ["No column secret can be filtered"],
      "body.filter.children.1.children.0.field": ["No column toString can be filtered"],
    });
  });

  it.each<[GridFilterCondition, string, string]>([
    [{ kind: "condition", field: "name", operator: "lt", value: "b" }, "operator", "The column name does not take lt"],
    [
      { kind: "condition", field: "active", operator: "between", from: 0, to: 1 },
      "operator",
      "The column active does not take between",
    ],
    [
      { kind: "condition", field: "amount", operator: "contains", value: "1" },
      "operator",
      "The column amount does not take contains",
    ],
    [
      { kind: "condition", field: "at", operator: "notContains", value: "1" },
      "operator",
      "The column at does not take notContains",
    ],
    [{ kind: "condition", field: "active", operator: "in", values: [1] }, "operator", "The column active does not take in"],
    [{ kind: "condition", field: "amount", operator: "isEmpty" }, "operator", "The column amount does not take isEmpty"],
    [{ kind: "condition", field: "amount", operator: "eq", value: "20" }, "value", "The column amount holds number values"],
    [{ kind: "condition", field: "name", operator: "neq", value: 1 }, "value", "The column name holds text values"],
    [{ kind: "condition", field: "active", operator: "eq", value: "yes" }, "value", "The column active holds boolean values"],
    [{ kind: "condition", field: "at", operator: "gte", value: "2026-01-01" }, "value", "The column at holds instant values"],
    [
      { kind: "condition", field: "at", operator: "between", from: "2026-01-01", to: "2026-02-01" },
      "from",
      "The column at holds instant values",
    ],
    [{ kind: "condition", field: "name", operator: "in", values: ["a", 2] }, "values.1", "The column name holds text values"],
  ])("refuses %j", (condition, part, message) => {
    const errors = errorsOf({ filter: only(condition), search: "" });

    expect(errors[`body.filter.children.0.${part}`]).toEqual([message]);
  });

  it("refuses a search when no field may be searched", () => {
    const catalog = { ...ROWS, searchFields: [] };

    expect(translateMatch({ filter: null, search: "x" }, catalog, "body.match")).toEqual({
      ok: false,
      errors: { "body.match.search": ["This grid has no search"] },
    });
    expect(translateMatch({ filter: null, search: "" }, catalog, "body.match")).toEqual({ ok: true, value: MATCH_ALL });
  });
});

describe("allOf", () => {
  const test: GridPredicate = { kind: "null", field: "nick" };

  it("leaves out tests that match everything, and does not wrap a single test", () => {
    expect(allOf([])).toEqual(MATCH_ALL);
    expect(allOf([MATCH_ALL, test])).toEqual(test);
    expect(allOf([test, MATCH_ALL, test])).toEqual({ kind: "and", children: [test, test] });
  });
});
