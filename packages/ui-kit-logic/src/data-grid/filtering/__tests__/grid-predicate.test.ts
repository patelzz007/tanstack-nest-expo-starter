import {
  type GridFilterCondition,
  type GridFilterGroup,
  type GridFilterNode,
  type GridPredicate,
  planGridQuery,
} from "@repo/contracts";
import { describe, expect, it } from "vite-plus/test";

import {
  compileGridCondition,
  compileGridPredicate,
  createGridFieldCatalog,
  createMemoryGridWarnings,
  emptyGridQuery,
  type GridCellInput,
  type GridFieldDefinition,
} from "../../index";

interface Row {
  readonly id: string;
  readonly title?: string | null;
  readonly revenue?: number | null;
  readonly done?: boolean;
  readonly createdAt?: number;
  readonly due?: string;
  readonly status?: string;
  readonly tags?: readonly string[];
}

const definitions: GridFieldDefinition<Row>[] = [
  { id: "title", kind: "text", label: "Title", read: (row: Row): GridCellInput => row.title },
  { id: "revenue", kind: "number", label: "Revenue", read: (row: Row): GridCellInput => row.revenue },
  { id: "done", kind: "boolean", label: "Done", read: (row: Row): GridCellInput => row.done },
  { id: "createdAt", kind: "instant", label: "Created", read: (row: Row): GridCellInput => row.createdAt },
  { id: "due", kind: "date", label: "Due", read: (row: Row): GridCellInput => row.due, searchable: true },
  { id: "status", kind: "enum", label: "Status", read: (row: Row): GridCellInput => row.status },
  { id: "tags", kind: "multi", label: "Tags", read: (row: Row): GridCellInput => row.tags },
];
const catalog = createGridFieldCatalog(definitions, createMemoryGridWarnings());

const rows: readonly Row[] = [
  {
    id: "a",
    title: "Émile's milk",
    revenue: 12_000,
    done: true,
    createdAt: 100,
    due: "2027-01-01",
    status: "ACTIVE",
    tags: ["x"],
  },
  { id: "b", title: "Bread", revenue: 500, done: false, createdAt: 200, due: "2027-02-01", status: "PAUSED", tags: ["y", "z"] },
  { id: "c", title: null, revenue: null, status: "ACTIVE" },
  { id: "d", title: "", revenue: 10_000, done: false, createdAt: 300, due: "2026-12-31", status: "CLOSED", tags: [] },
];

/** The ids of the rows the filter (one node, or several joined by `and`) matches, with an optional search. */
function matching(nodes: readonly GridFilterNode[], search = ""): string[] {
  const filter: GridFilterGroup | null = nodes.length === 0 ? null : { kind: "group", combinator: "and", children: nodes };
  const query = { ...emptyGridQuery(20), search, filter };
  const planned = planGridQuery(query, catalog.policies);
  if (!planned.ok) throw new Error(planned.issues.map((issue) => issue.message).join("; "));
  const matches = compileGridPredicate(planned.plan.where, catalog);
  return rows.filter(matches).map((row: Row): string => row.id);
}

/** A condition type without its kind and field, for each operator family. */
type ConditionBody<TCondition> = TCondition extends GridFilterCondition ? Omit<TCondition, "kind" | "field"> : TCondition;

/** A condition on `field`. */
const condition = (field: string, body: ConditionBody<GridFilterCondition>): GridFilterCondition => ({
  kind: "condition",
  field,
  ...body,
});

describe("text", () => {
  it("matches text operators without regard to case, keeping accents, as the API does", () => {
    expect(matching([condition("title", { operator: "contains", value: "ÉMILE" })])).toEqual(["a"]);
    expect(matching([condition("title", { operator: "contains", value: "EMILE" })])).toEqual([]);
    expect(matching([condition("title", { operator: "startsWith", value: "bre" })])).toEqual(["b"]);
    expect(matching([condition("title", { operator: "endsWith", value: "MILK" })])).toEqual(["a"]);
  });

  it("compares equality and sets exactly, as the API does", () => {
    expect(matching([condition("title", { operator: "eq", value: "Bread" })])).toEqual(["b"]);
    expect(matching([condition("title", { operator: "eq", value: "bread" })])).toEqual([]);
    expect(matching([condition("title", { operator: "in", values: ["Bread", "nope"] })])).toEqual(["b"]);
    expect(matching([condition("title", { operator: "in", values: ["BREAD"] })])).toEqual([]);
  });

  it("matches an empty cell with the negations only", () => {
    expect(matching([condition("title", { operator: "neq", value: "Bread" })])).toEqual(["a", "c", "d"]);
    expect(matching([condition("title", { operator: "notContains", value: "milk" })])).toEqual(["b", "c", "d"]);
    expect(matching([condition("title", { operator: "notIn", values: ["Bread"] })])).toEqual(["a", "c", "d"]);
    expect(matching([condition("title", { operator: "isEmpty" })])).toEqual(["c", "d"]);
    expect(matching([condition("title", { operator: "isNotEmpty" })])).toEqual(["a", "b"]);
  });
});

describe("numbers, flags, instants and dates", () => {
  it("orders numbers, with `between` inclusive at both ends", () => {
    expect(matching([condition("revenue", { operator: "gt", value: 10_000 })])).toEqual(["a"]);
    expect(matching([condition("revenue", { operator: "gte", value: 10_000 })])).toEqual(["a", "d"]);
    expect(matching([condition("revenue", { operator: "lt", value: 10_000 })])).toEqual(["b"]);
    expect(matching([condition("revenue", { operator: "lte", value: 10_000 })])).toEqual(["b", "d"]);
    expect(matching([condition("revenue", { operator: "between", from: 500, to: 10_000 })])).toEqual(["b", "d"]);
    expect(matching([condition("revenue", { operator: "eq", value: 500 })])).toEqual(["b"]);
    expect(matching([condition("revenue", { operator: "in", values: [500, 12_000] })])).toEqual(["a", "b"]);
  });

  it("tests flags for equality and emptiness", () => {
    expect(matching([condition("done", { operator: "eq", value: false })])).toEqual(["b", "d"]);
    expect(matching([condition("done", { operator: "neq", value: false })])).toEqual(["a", "c"]);
    expect(matching([condition("done", { operator: "isEmpty" })])).toEqual(["c"]);
  });

  it("orders instants as epoch milliseconds and dates as calendar days", () => {
    expect(matching([condition("createdAt", { operator: "between", from: 150, to: 300 })])).toEqual(["b", "d"]);
    expect(matching([condition("due", { operator: "lt", value: "2027-01-01" })])).toEqual(["d"]);
    expect(matching([condition("due", { operator: "between", from: "2027-01-01", to: "2027-02-01" })])).toEqual(["a", "b"]);
    expect(matching([condition("due", { operator: "eq", value: "2027-02-01" })])).toEqual(["b"]);
  });
});

describe("enums and multi-select", () => {
  it("compares enum keys exactly", () => {
    expect(matching([condition("status", { operator: "eq", value: "active" })])).toEqual([]);
    expect(matching([condition("status", { operator: "in", values: ["ACTIVE", "CLOSED"] })])).toEqual(["a", "c", "d"]);
    expect(matching([condition("status", { operator: "notIn", values: ["ACTIVE"] })])).toEqual(["b", "d"]);
  });

  it("matches a list holding any of the values, none of them, or nothing", () => {
    expect(matching([condition("tags", { operator: "in", values: ["z", "q"] })])).toEqual(["b"]);
    expect(matching([condition("tags", { operator: "notIn", values: ["x"] })])).toEqual(["b", "c", "d"]);
    expect(matching([condition("tags", { operator: "isEmpty" })])).toEqual(["c", "d"]);
  });
});

describe("groups and search", () => {
  it("evaluates nested AND and OR groups", () => {
    const nested: GridFilterNode = {
      kind: "group",
      combinator: "or",
      children: [
        {
          kind: "group",
          combinator: "and",
          children: [
            condition("status", { operator: "eq", value: "ACTIVE" }),
            condition("revenue", { operator: "gt", value: 10_000 }),
          ],
        },
        {
          kind: "group",
          combinator: "and",
          children: [
            condition("status", { operator: "eq", value: "CLOSED" }),
            condition("due", { operator: "gte", value: "2026-01-01" }),
          ],
        },
      ],
    };
    expect(matching([nested])).toEqual(["a", "d"]);
  });

  it("matches a search whose whole text is in some searchable field, without regard to case", () => {
    expect(matching([], " MILK ")).toEqual(["a"]);
    expect(matching([], "x")).toEqual(["a"]);
    expect(matching([], "2027-02")).toEqual(["b"]);
    expect(matching([], "milk active")).toEqual([]);
    expect(matching([condition("done", { operator: "eq", value: false })], "bread")).toEqual(["b"]);
  });

  it("matches every row when there is no predicate", () => {
    expect(matching([])).toEqual(["a", "b", "c", "d"]);
  });
});

describe("predicates that no plan of this catalogue makes", () => {
  it("matches no row for a condition on an unknown field, and skips unknown fields in a search", () => {
    const ghost: GridPredicate = { kind: "condition", fieldKind: "text", condition: condition("ghost", { operator: "isEmpty" }) };
    expect(rows.filter(compileGridPredicate(ghost, catalog))).toEqual([]);
    const search: GridPredicate = { kind: "search", terms: ["bread"], fields: ["ghost", "title"] };
    expect(rows.filter(compileGridPredicate(search, catalog)).map((row) => row.id)).toEqual(["b"]);
  });

  it("matches only cells of the operand's kind for an order test", () => {
    const numeric = compileGridCondition(condition("x", { operator: "gt", value: 1 }));
    expect(numeric({ kind: "date", value: "2027-01-01" })).toBe(false);
    const text = compileGridCondition(condition("x", { operator: "gt", value: "2026-01-01" }));
    expect(text({ kind: "number", value: 5 })).toBe(false);
    expect(text({ kind: "date", value: "2026-01-01" })).toBe(false);
  });
});
