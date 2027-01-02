import {
  GRID_FILTER_MAX_CHILDREN,
  type GridFilterCondition,
  type GridFilterGroup,
  GridFilterGroupSchema,
  type GridFilterNode,
  planGridQuery,
} from "@repo/contracts";
import * as fc from "fast-check";
import { describe, expect, it } from "vite-plus/test";

import {
  sampleCatalog,
  sampleConditionArbitrary,
  sampleGroupArbitrary,
  type SampleRow,
  sampleRowArbitrary,
} from "../../../../test/data-grid/grid-fixtures";
import { canonicalGridFilterKey, compileGridPredicate, emptyGridQuery, simplifyGridFilter } from "../../index";

const catalog = sampleCatalog();
const a: GridFilterCondition = { kind: "condition", field: "title", operator: "contains", value: "milk" };
const b: GridFilterCondition = { kind: "condition", field: "revenue", operator: "gt", value: 1 };
const c: GridFilterCondition = { kind: "condition", field: "done", operator: "eq", value: true };

const and = (...children: GridFilterNode[]): GridFilterGroup => ({ kind: "group", combinator: "and", children });
const or = (...children: GridFilterNode[]): GridFilterGroup => ({ kind: "group", combinator: "or", children });

/** The ids of the rows a filter matches. */
function matches(filter: GridFilterGroup | null, rows: readonly SampleRow[]): string[] {
  const planned = planGridQuery({ ...emptyGridQuery(20), filter }, catalog.policies);
  if (!planned.ok) throw new Error("The sample filter does not plan");
  const test = compileGridPredicate(planned.plan.where, catalog);
  return rows.filter(test).map((row: SampleRow): string => row.id);
}

describe("simplifyGridFilter", () => {
  it("splices a group into a parent of the same combinator", () => {
    expect(simplifyGridFilter(and(a, and(b, c)))).toEqual(and(a, b, c));
    expect(simplifyGridFilter(or(a, or(b, or(c))))).toEqual(or(a, b, c));
  });

  it("keeps a group of the other combinator nested", () => {
    expect(simplifyGridFilter(and(a, or(b, c)))).toEqual(and(a, or(b, c)));
  });

  it("unwraps a group of one, and a root holding one group", () => {
    expect(simplifyGridFilter(and(a, or(b)))).toEqual(and(a, b));
    expect(simplifyGridFilter(and(or(a, b)))).toEqual(or(a, b));
    expect(simplifyGridFilter(or(a))).toEqual(and(a));
  });

  it("removes empty groups, and returns null for a filter of nothing", () => {
    expect(simplifyGridFilter(and(a, or(), and(or())))).toEqual(and(a));
    expect(simplifyGridFilter(and(or(), and()))).toBeNull();
    expect(simplifyGridFilter(null)).toBeNull();
  });

  it("removes repeated children, in any order of their parts", () => {
    expect(simplifyGridFilter(or(a, b, a))).toEqual(or(a, b));
    expect(simplifyGridFilter(or(and(a, b), and(b, a), c))).toEqual(or(and(a, b), c));
    const set = (values: number[]): GridFilterCondition => ({ kind: "condition", field: "revenue", operator: "in", values });
    expect(simplifyGridFilter(and(set([1, 2]), set([2, 1, 1])))).toEqual(and(set([1, 2])));
  });

  it("leaves a group nested when splicing it would pass the children bound", () => {
    const many = Array.from({ length: GRID_FILTER_MAX_CHILDREN }, (_: undefined, index: number): GridFilterCondition => ({
      kind: "condition",
      field: "revenue",
      operator: "eq",
      value: index,
    }));
    const filter = and(...many.slice(0, 15), and(...many.slice(15), a, b, c, { ...b, value: 99 }, { ...c, value: false }));
    const simple = simplifyGridFilter(filter);
    expect(simple?.children).toHaveLength(16);
    expect(GridFilterGroupSchema.safeParse(simple).success).toBe(true);
  });

  it("keeps a place for each child after a group before splicing it, and splices it once a repeat after it goes", () => {
    const many = Array.from({ length: GRID_FILTER_MAX_CHILDREN - 1 }, (_: undefined, index: number): GridFilterCondition => ({
      kind: "condition",
      field: "revenue",
      operator: "eq",
      value: index,
    }));
    // Splicing the 19 first would leave no place for both of a and b: 21 children, which the contract refuses.
    const crowded = simplifyGridFilter(and(and(...many), a, b));
    expect(crowded).toEqual(and(and(...many), a, b));
    expect(GridFilterGroupSchema.safeParse(crowded).success).toBe(true);
    // The second a is a repeat; once it goes there is a place, and the 19 are spliced.
    const spliced = simplifyGridFilter(and(and(...many), a, a));
    expect(spliced).toEqual(and(...many, a));
    expect(simplifyGridFilter(spliced)).toEqual(spliced);
  });
});

describe("canonicalGridFilterKey", () => {
  it("is the same for groups in any child order and sets in any value order", () => {
    expect(canonicalGridFilterKey(and(a, b))).toBe(canonicalGridFilterKey(and(b, a)));
    expect(canonicalGridFilterKey(and(a, b))).not.toBe(canonicalGridFilterKey(or(a, b)));
    const set = (values: (string | number)[]): GridFilterCondition => ({
      kind: "condition",
      field: "status",
      operator: "in",
      values,
    });
    expect(canonicalGridFilterKey(set(["B", 2, "A", 10]))).toBe(canonicalGridFilterKey(set([10, "A", 2, "B", "B"])));
    expect(canonicalGridFilterKey(set(["A"]))).not.toBe(canonicalGridFilterKey(set(["A", "B"])));
  });

  it("writes a condition as its field, operator and operands", () => {
    const eq: GridFilterCondition = { kind: "condition", field: "done", operator: "eq", value: true };
    expect(canonicalGridFilterKey(eq)).toBe('["done","eq",true]');
    const mixed = and(eq, { ...eq, value: 1 }, { ...eq, value: "x" });
    expect(canonicalGridFilterKey(mixed)).toBe(canonicalGridFilterKey(and({ ...eq, value: "x" }, eq, { ...eq, value: 1 })));
  });
});

describe("simplification properties", () => {
  const filters = fc.oneof(
    sampleGroupArbitrary(4),
    // Structure that simplification removes: empty groups, groups of one and repeats.
    fc
      .tuple(sampleConditionArbitrary, sampleGroupArbitrary(2))
      .map(([condition, group]) => and(or(), group, condition, and(condition), or(group))),
  );
  const rows = fc.array(sampleRowArbitrary, { maxLength: 25 });

  it("matches exactly the rows the original matches", () => {
    fc.assert(
      fc.property(filters, rows, (filter, sample) => {
        expect(matches(simplifyGridFilter(filter), sample)).toEqual(matches(filter, sample));
      }),
      { numRuns: 300 },
    );
  });

  it("is idempotent, and gives a filter the contract accepts", () => {
    fc.assert(
      fc.property(filters, (filter) => {
        const once = simplifyGridFilter(filter);
        expect(simplifyGridFilter(once)).toEqual(once);
        expect(once === null || GridFilterGroupSchema.safeParse(once).success).toBe(true);
      }),
    );
  });
});
