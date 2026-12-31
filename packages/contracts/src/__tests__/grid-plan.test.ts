import { describe, expect, it } from "vite-plus/test";

import {
  compareFormOfGridCondition,
  foldGridText,
  GRID_FILTER_OPERATORS,
  GRID_OPERATORS_BY_KIND,
  gridConditionFits,
  gridConditionOperands,
  type GridFieldPolicies,
  type GridFieldPolicy,
  type GridFilterCondition,
  type GridFilterGroup,
  type GridQuery,
  gridSearchTerms,
  isGridOperatorAllowed,
  planGridQuery,
} from "../index.js";

const policy = (kind: GridFieldPolicy["kind"], overrides: Partial<GridFieldPolicy> = {}): GridFieldPolicy => ({
  kind,
  filterable: true,
  sortable: true,
  searchable: kind === "text",
  ...overrides,
});

const policies: GridFieldPolicies = new Map([
  ["title", policy("text")],
  ["revenue", policy("number")],
  ["done", policy("boolean")],
  ["createdAt", policy("instant")],
  ["due", policy("date")],
  ["status", policy("enum")],
  ["tags", policy("multi", { sortable: false })],
  ["secret", policy("text", { filterable: false, sortable: false, searchable: false })],
]);

const query: GridQuery = {
  sorting: [],
  filter: null,
  search: "",
  pagination: { kind: "offset", pageIndex: 0, pageSize: 20 },
  grouping: [],
};

const eq = (field: string, value: string | number | boolean): GridFilterCondition => ({
  kind: "condition",
  field,
  operator: "eq",
  value,
});

describe("operators by kind", () => {
  it("lists every operator once, and each kind takes emptiness tests", () => {
    expect(new Set(GRID_FILTER_OPERATORS).size).toBe(GRID_FILTER_OPERATORS.length);
    for (const operators of Object.values(GRID_OPERATORS_BY_KIND)) {
      expect(operators).toContain("isEmpty");
      expect(operators).toContain("isNotEmpty");
    }
  });

  it("gives text the text operators, numbers and instants the order, and booleans only equality", () => {
    expect(isGridOperatorAllowed("text", "contains")).toBe(true);
    expect(isGridOperatorAllowed("number", "contains")).toBe(false);
    expect(isGridOperatorAllowed("instant", "between")).toBe(true);
    expect(isGridOperatorAllowed("instant", "in")).toBe(false);
    expect(isGridOperatorAllowed("boolean", "lt")).toBe(false);
    expect(isGridOperatorAllowed("multi", "eq")).toBe(false);
  });
});

describe("gridConditionOperands and gridConditionFits", () => {
  it("reads the operands of each operator family", () => {
    expect(gridConditionOperands(eq("a", 1))).toEqual([1]);
    expect(gridConditionOperands({ kind: "condition", field: "a", operator: "in", values: ["x", "y"] })).toEqual(["x", "y"]);
    expect(gridConditionOperands({ kind: "condition", field: "a", operator: "between", from: 1, to: 2 })).toEqual([1, 2]);
    expect(gridConditionOperands({ kind: "condition", field: "a", operator: "isEmpty" })).toEqual([]);
  });

  it("checks the operator and the type of every operand against the field's kind", () => {
    expect(gridConditionFits("number", eq("a", 1))).toBe(true);
    expect(gridConditionFits("number", eq("a", "1"))).toBe(false);
    expect(gridConditionFits("boolean", eq("a", true))).toBe(true);
    expect(gridConditionFits("date", eq("a", "2027-01-01"))).toBe(true);
    expect(gridConditionFits("date", eq("a", "1 Jan"))).toBe(false);
    expect(gridConditionFits("enum", { kind: "condition", field: "a", operator: "in", values: ["x", 2] })).toBe(true);
    expect(gridConditionFits("text", { kind: "condition", field: "a", operator: "lt", value: "b" })).toBe(false);
  });
});

describe("foldGridText and gridSearchTerms", () => {
  it("folds case without a locale, and keeps accents, as the API does", () => {
    expect(foldGridText("Émile")).toBe("émile");
    expect(foldGridText("STRASSE")).toBe("strasse");
  });

  it("looks for a search's whole text, trimmed and folded, as the API does", () => {
    expect(gridSearchTerms("  Milk  BREAD ")).toEqual(["milk  bread"]);
    expect(gridSearchTerms("   ")).toEqual([]);
  });
});

describe("compareFormOfGridCondition", () => {
  it("folds the operand of a text operator on a text field, and leaves equality and other kinds as they are", () => {
    expect(compareFormOfGridCondition("text", eq("title", "Émile"))).toEqual(eq("title", "Émile"));
    expect(compareFormOfGridCondition("enum", eq("status", "ACTIVE"))).toEqual(eq("status", "ACTIVE"));
    expect(compareFormOfGridCondition("text", eq("title", 3))).toEqual(eq("title", 3));
    expect(
      compareFormOfGridCondition("text", { kind: "condition", field: "title", operator: "contains", value: "MILK" }),
    ).toEqual({ kind: "condition", field: "title", operator: "contains", value: "milk" });
    expect(
      compareFormOfGridCondition("enum", { kind: "condition", field: "status", operator: "startsWith", value: "AC" }),
    ).toEqual({ kind: "condition", field: "status", operator: "startsWith", value: "AC" });
  });

  it("lists each value of a set once, exactly as given", () => {
    const set: GridFilterCondition = { kind: "condition", field: "title", operator: "in", values: ["A", "a", 1, 1] };
    expect(compareFormOfGridCondition("text", set)).toEqual({ ...set, values: ["A", "a", 1] });
    expect(compareFormOfGridCondition("enum", set)).toEqual({ ...set, values: ["A", "a", 1] });
  });

  it("leaves order and emptiness tests as they are", () => {
    const range: GridFilterCondition = { kind: "condition", field: "revenue", operator: "between", from: 1, to: 2 };
    expect(compareFormOfGridCondition("number", range)).toBe(range);
  });

  it("gives a condition of every operator a compare form that keeps its operator", () => {
    const samples: readonly GridFilterCondition[] = GRID_FILTER_OPERATORS.map((operator): GridFilterCondition => {
      if (operator === "in" || operator === "notIn") return { kind: "condition", field: "f", operator, values: ["A"] };
      if (operator === "between") return { kind: "condition", field: "f", operator, from: 1, to: 2 };
      if (operator === "isEmpty" || operator === "isNotEmpty") return { kind: "condition", field: "f", operator };
      if (operator === "eq" || operator === "neq") return { kind: "condition", field: "f", operator, value: "A" };
      if (operator === "lt" || operator === "lte" || operator === "gt" || operator === "gte") {
        return { kind: "condition", field: "f", operator, value: 1 };
      }
      return { kind: "condition", field: "f", operator, value: "A" };
    });
    for (const sample of samples) {
      expect(compareFormOfGridCondition("text", sample).operator).toBe(sample.operator);
      expect(compareFormOfGridCondition("number", sample).operator).toBe(sample.operator);
    }
  });
});

describe("planGridQuery", () => {
  it("plans an empty query as every row, in the given page", () => {
    expect(planGridQuery(query, policies)).toEqual({
      ok: true,
      plan: { where: null, orderBy: [], page: { kind: "offset", offset: 0, limit: 20 }, grouping: [] },
    });
  });

  it("plans nested groups, the order with each field's kind, a cursor page and the grouping", () => {
    const result = planGridQuery(
      {
        sorting: [{ field: "revenue", direction: "desc", nulls: "last" }],
        filter: {
          kind: "group",
          combinator: "or",
          children: [
            { kind: "group", combinator: "and", children: [eq("status", "ACTIVE"), eq("title", "Milk")] },
            { kind: "condition", field: "createdAt", operator: "gte", value: 1_767_225_600_000 },
          ],
        },
        search: "",
        pagination: { kind: "cursor", cursor: "abc", pageSize: 10 },
        grouping: ["status"],
      },
      policies,
    );
    expect(result).toEqual({
      ok: true,
      plan: {
        where: {
          kind: "any",
          children: [
            {
              kind: "all",
              children: [
                { kind: "condition", fieldKind: "enum", condition: eq("status", "ACTIVE") },
                { kind: "condition", fieldKind: "text", condition: eq("title", "Milk") },
              ],
            },
            {
              kind: "condition",
              fieldKind: "instant",
              condition: { kind: "condition", field: "createdAt", operator: "gte", value: 1_767_225_600_000 },
            },
          ],
        },
        orderBy: [{ field: "revenue", direction: "desc", nulls: "last", fieldKind: "number" }],
        page: { kind: "cursor", cursor: "abc", limit: 10 },
        grouping: ["status"],
      },
    });
  });

  it("joins the search over the searchable fields with the filter, and plans a search alone", () => {
    const filter: GridFilterGroup = { kind: "group", combinator: "and", children: [eq("done", false)] };
    const both = planGridQuery({ ...query, search: "Milk", filter }, policies);
    const search = { kind: "search", terms: ["milk"], fields: ["title"] };
    expect(both.ok && both.plan.where).toEqual({
      kind: "all",
      children: [search, { kind: "all", children: [{ kind: "condition", fieldKind: "boolean", condition: eq("done", false) }] }],
    });
    const alone = planGridQuery({ ...query, search: "Milk" }, policies);
    expect(alone.ok && alone.plan.where).toEqual(search);
  });

  it("plans a group with nothing in it as no condition", () => {
    const result = planGridQuery({ ...query, filter: { kind: "group", combinator: "and", children: [] } }, policies);
    expect(result.ok && result.plan.where).toBeNull();
  });

  it("refuses, with every issue, unknown fields, fields not allowed for the use, wrong operators and operands", () => {
    const result = planGridQuery(
      {
        ...query,
        sorting: [
          { field: "nope", direction: "asc", nulls: "last" },
          { field: "tags", direction: "asc", nulls: "first" },
        ],
        filter: {
          kind: "group",
          combinator: "and",
          children: [
            eq("ghost", 1),
            eq("secret", "x"),
            eq("revenue", "lots"),
            { kind: "condition", field: "done", operator: "lt", value: 1 },
          ],
        },
        grouping: ["phantom"],
      },
      policies,
    );
    expect(result).toEqual({
      ok: false,
      issues: [
        { path: "filter.children.0.field", message: 'Unknown field "ghost"' },
        { path: "filter.children.1.field", message: 'The field "secret" is not filterable' },
        { path: "filter.children.2", message: 'The number field "revenue" cannot take "eq" with these values' },
        { path: "filter.children.3", message: 'The boolean field "done" cannot take "lt" with these values' },
        { path: "sorting.0.field", message: 'Unknown field "nope"' },
        { path: "sorting.1.field", message: 'The field "tags" is not sortable' },
        { path: "grouping.0", message: 'Unknown field "phantom"' },
      ],
    });
  });
});
