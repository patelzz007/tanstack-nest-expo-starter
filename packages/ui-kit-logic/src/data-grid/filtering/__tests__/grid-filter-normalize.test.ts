import {
  GRID_FILTER_MAX_CHILDREN,
  GRID_FILTER_MAX_CONDITIONS,
  GRID_MAX_SET_VALUES,
  type GridFilterCondition,
  GridFilterGroupSchema,
} from "@repo/contracts";
import * as fc from "fast-check";
import { describe, expect, it } from "vite-plus/test";

import { sampleCatalog, sampleGroupArbitrary } from "../../../../test/data-grid/grid-fixtures";
import { createMemoryGridWarnings, normalizeGridFilter, type GridWarningCode } from "../../index";

const catalog = sampleCatalog();
const title: GridFilterCondition = { kind: "condition", field: "title", operator: "contains", value: "milk" };

/** The filter normalised, with the codes of the warnings it gave. */
function normalize(input: object | null): { filter: object | null; codes: GridWarningCode[] } {
  const warnings = createMemoryGridWarnings();
  const filter = normalizeGridFilter(input, catalog, warnings);
  return { filter, codes: warnings.list().map((warning) => warning.code) };
}

const group = (children: readonly object[], combinator = "and"): object => ({ kind: "group", combinator, children });

describe("normalizeGridFilter", () => {
  it("keeps a valid filter as it is, without a warning", () => {
    const valid = group([title, group([{ kind: "condition", field: "revenue", operator: "gt", value: 3 }], "or")]);
    expect(normalize(valid)).toEqual({ filter: valid, codes: [] });
  });

  it("reads `null` as no filter, and a single condition as a group of one", () => {
    expect(normalize(null)).toEqual({ filter: null, codes: [] });
    expect(normalize(title)).toEqual({ filter: group([title]), codes: [] });
  });

  it("drops a condition on a missing or unfilterable column, with filter-without-column", () => {
    const orphan = { kind: "condition", field: "ghost", operator: "isEmpty" };
    expect(normalize(group([title, orphan]))).toEqual({ filter: group([title]), codes: ["filter-without-column"] });
  });

  it("drops an unknown operator, a type mismatch and an unreadable condition, each with its own code", () => {
    const unknown = { kind: "condition", field: "title", operator: "like", value: "%a%" };
    const mismatch = { kind: "condition", field: "revenue", operator: "contains", value: "1" };
    const wrongType = { kind: "condition", field: "revenue", operator: "eq", value: "one" };
    const unreadable = { kind: "condition", field: "title", operator: "between", from: 3, to: 1 };
    const noField = { kind: "condition", operator: "isEmpty" };
    expect(normalize(group([title, unknown, mismatch, wrongType, unreadable, noField]))).toEqual({
      filter: group([title]),
      codes: ["filter-unknown-operator", "filter-type-mismatch", "filter-type-mismatch", "filter-invalid", "filter-invalid"],
    });
  });

  it("drops nodes that are neither conditions nor groups, and groups without a combinator", () => {
    const badGroup = { kind: "group", combinator: "xor", children: [title] };
    expect(normalize(group([title, { kind: "rule" }, badGroup]))).toEqual({
      filter: group([title]),
      codes: ["filter-invalid", "filter-invalid"],
    });
    expect(normalize({ kind: "group", combinator: "and", children: [title, "text", 3, null, [title]] })).toEqual({
      filter: group([title]),
      codes: ["filter-invalid", "filter-invalid", "filter-invalid", "filter-invalid"],
    });
    expect(normalize({ nonsense: true })).toEqual({ filter: null, codes: ["filter-invalid"] });
  });

  it("drops groups left empty, and returns null when nothing is left", () => {
    const orphan = { kind: "condition", field: "ghost", operator: "isEmpty" };
    expect(normalize(group([group([orphan]), title]))).toEqual({ filter: group([title]), codes: ["filter-without-column"] });
    expect(normalize(group([orphan]))).toEqual({ filter: null, codes: ["filter-without-column"] });
  });

  it("drops groups past the depth bound without reading them", () => {
    let deep: object = group([title]);
    for (let level = 0; level < 10_000; level += 1) deep = group([deep]);
    const { filter, codes } = normalize(group([title, deep]));
    expect(filter).toEqual(group([title]));
    expect(codes).toEqual(["query-limit-exceeded"]);
  });

  it("keeps the first children, conditions and set values past their bounds, with one warning each", () => {
    const many = Array.from({ length: GRID_FILTER_MAX_CHILDREN + 5 }, () => title);
    const wide = normalize(group(many));
    expect(wide.codes).toEqual(["query-limit-exceeded"]);
    expect(GridFilterGroupSchema.parse(wide.filter)).toMatchObject({ children: many.slice(0, GRID_FILTER_MAX_CHILDREN) });

    const groups = Array.from({ length: 6 }, () => group(Array.from({ length: GRID_FILTER_MAX_CHILDREN }, () => title)));
    const crowded = normalize(group(groups));
    expect(crowded.codes).toEqual(["query-limit-exceeded"]);
    expect(GridFilterGroupSchema.safeParse(crowded.filter).success).toBe(true);
    const kept = GridFilterGroupSchema.parse(crowded.filter);
    expect(kept.children).toHaveLength(Math.ceil(GRID_FILTER_MAX_CONDITIONS / GRID_FILTER_MAX_CHILDREN));

    const values = Array.from({ length: GRID_MAX_SET_VALUES + 1 }, (_: undefined, index: number) => index);
    const set = normalize(group([{ kind: "condition", field: "revenue", operator: "in", values }]));
    expect(set).toEqual({
      filter: group([{ kind: "condition", field: "revenue", operator: "in", values: values.slice(0, GRID_MAX_SET_VALUES) }]),
      codes: ["query-limit-exceeded"],
    });
  });

  it("keeps every valid filter of the catalogue unchanged", () => {
    fc.assert(
      fc.property(sampleGroupArbitrary(4), (filter) => {
        expect(normalize(filter)).toEqual({ filter, codes: [] });
      }),
    );
  });

  it("never throws on arbitrary JSON, and always returns a filter the contract accepts", () => {
    fc.assert(
      fc.property(fc.object({ maxDepth: 6 }), (input) => {
        const { filter } = normalize(input);
        expect(filter === null || GridFilterGroupSchema.safeParse(filter).success).toBe(true);
      }),
    );
  });
});
