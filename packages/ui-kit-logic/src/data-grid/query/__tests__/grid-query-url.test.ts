import type { GridFilterGroup, GridQuery } from "@repo/contracts";
import * as fc from "fast-check";
import { describe, expect, it } from "vite-plus/test";

import { sampleCatalog, sampleQueryArbitrary } from "../../../../test/data-grid/grid-fixtures";
import {
  createMemoryGridWarnings,
  decodeGridQueryParams,
  emptyGridQuery,
  encodeGridQueryParams,
  GRID_URL_MAX_PARAM_LENGTH,
  GRID_URL_VERSION,
  gridUrlParamNames,
  normalizeGridQuery,
} from "../../index";

const catalog = sampleCatalog();
const defaults: GridQuery = emptyGridQuery(20);
const filter: GridFilterGroup = {
  kind: "group",
  combinator: "and",
  children: [
    { kind: "condition", field: "status", operator: "in", values: ["ACTIVE", "PAUSED"] },
    {
      kind: "group",
      combinator: "or",
      children: [
        { kind: "condition", field: "revenue", operator: "between", from: 1, to: 10 },
        { kind: "condition", field: "title", operator: "isEmpty" },
        { kind: "condition", field: "title", operator: "contains", value: "milk" },
      ],
    },
  ],
};
const full: GridQuery = {
  sorting: [
    { field: "revenue", direction: "desc", nulls: "last" },
    { field: "title", direction: "asc", nulls: "first" },
  ],
  filter,
  search: "milk & bread",
  pagination: { kind: "offset", pageIndex: 2, pageSize: 50 },
  grouping: ["status", "done"],
};

/** Decodes with a fresh warning list, giving both the query and the warning codes. */
function decode(
  params: ReadonlyMap<string, string>,
  base: GridQuery = defaults,
  prefix = "",
): { query: GridQuery; codes: string[] } {
  const warnings = createMemoryGridWarnings();
  const query = decodeGridQueryParams(params, catalog, base, warnings, prefix);
  return { query, codes: warnings.list().map((warning) => warning.code) };
}

describe("encodeGridQueryParams", () => {
  it("writes nothing for the default query", () => {
    expect(encodeGridQueryParams(defaults, defaults)).toEqual(new Map());
  });

  it("writes each part that differs, compactly, with the version", () => {
    expect(Object.fromEntries(encodeGridQueryParams(full, defaults))).toEqual({
      v: GRID_URL_VERSION,
      sort: "revenue:desc:last,title:asc:first",
      q: "milk & bread",
      f: '["&",["status","in","ACTIVE","PAUSED"],["|",["revenue","between",1,10],["title","isEmpty"],["title","contains","milk"]]]',
      page: "3",
      size: "50",
      group: "status,done",
    });
  });

  it("writes a cursor, and puts a prefix on every name", () => {
    const base: GridQuery = { ...defaults, pagination: { kind: "cursor", cursor: null, pageSize: 20 } };
    const query: GridQuery = { ...base, pagination: { kind: "cursor", cursor: "abc", pageSize: 20 } };
    expect(Object.fromEntries(encodeGridQueryParams(query, base, "t_"))).toEqual({ t_v: "1", t_cursor: "abc" });
    expect(gridUrlParamNames("t_")).toEqual(["t_v", "t_sort", "t_q", "t_f", "t_page", "t_size", "t_cursor", "t_group"]);
    expect(gridUrlParamNames()).toContain("sort");
  });
});

describe("decodeGridQueryParams", () => {
  it("reads back what it wrote", () => {
    expect(decode(encodeGridQueryParams(full, defaults))).toEqual({ query: full, codes: [] });
  });

  it("gives the defaults for an empty address, and fills missing parts from them", () => {
    expect(decode(new Map())).toEqual({ query: defaults, codes: [] });
    const { query } = decode(new Map([["page", "2"]]));
    expect(query.pagination).toEqual({ kind: "offset", pageIndex: 1, pageSize: 20 });
    expect(decode(new Map([["size", "5"]])).query.pagination).toEqual({ kind: "offset", pageIndex: 0, pageSize: 5 });
  });

  it("reads a sort without a null order as nulls last, and empty sort and grouping as none", () => {
    const base: GridQuery = { ...defaults, sorting: [{ field: "title", direction: "asc", nulls: "last" }], grouping: ["status"] };
    expect(decode(new Map([["sort", "revenue:desc"]])).query.sorting).toEqual([
      { field: "revenue", direction: "desc", nulls: "last" },
    ]);
    const cleared = decode(
      new Map([
        ["sort", ""],
        ["group", ""],
      ]),
      base,
    ).query;
    expect([cleared.sorting, cleared.grouping]).toEqual([[], []]);
  });

  it("reads a cursor in a grid that pages by cursor, from the start when there is none", () => {
    const base: GridQuery = { ...defaults, pagination: { kind: "cursor", cursor: null, pageSize: 20 } };
    expect(decode(new Map([["t_cursor", "abc"]]), base, "t_").query.pagination).toEqual({
      kind: "cursor",
      cursor: "abc",
      pageSize: 20,
    });
    expect(decode(new Map([["t_size", "5"]]), base, "t_").query.pagination).toEqual({
      kind: "cursor",
      cursor: null,
      pageSize: 5,
    });
  });

  it("drops what it cannot use, with warnings, and keeps the rest", () => {
    const { query, codes } = decode(
      new Map([
        ["sort", "ghost:asc:last,title:sideways:last,revenue:desc:first"],
        ["f", '["&",["ghost","eq",1],["revenue","contains","x"],["status","teleport","A"],42,[7,"eq"],["done","eq",true]]'],
        ["page", "zero"],
        ["group", "status,ghost"],
      ]),
    );
    expect(query).toEqual({
      ...defaults,
      sorting: [{ field: "revenue", direction: "desc", nulls: "first" }],
      filter: { kind: "group", combinator: "and", children: [{ kind: "condition", field: "done", operator: "eq", value: true }] },
      grouping: ["status"],
    });
    expect(codes).toEqual(
      expect.arrayContaining([
        "sort-without-column",
        "query-invalid",
        "filter-without-column",
        "filter-type-mismatch",
        "filter-unknown-operator",
        "filter-invalid",
        "grouping-without-column",
      ]),
    );
  });

  it("gives the default filter for a filter that is not JSON, and reads a bare condition as a group of one", () => {
    expect(decode(new Map([["f", "[oops"]]))).toEqual({ query: defaults, codes: ["query-invalid"] });
    expect(decode(new Map([["f", '["done","isEmpty"]']])).query.filter).toEqual({
      kind: "group",
      combinator: "and",
      children: [{ kind: "condition", field: "done", operator: "isEmpty" }],
    });
  });

  it("stops reading a filter deeper than the bound", () => {
    const deep = '["&",["|",["&",["|",["&",["done","isEmpty"]]]]]]';
    const { codes } = decode(new Map([["f", deep]]));
    expect(codes.length).toBeGreaterThan(0);
  });

  it("ignores a parameter longer than the bound before reading it, with a warning, and keeps the rest", () => {
    const huge = `["|",${Array.from({ length: 5000 }, () => '["title","contains","milk"]').join(",")}]`;
    expect(huge.length).toBeGreaterThan(GRID_URL_MAX_PARAM_LENGTH);
    const read = decode(
      new Map([
        ["f", huge],
        ["sort", "revenue:desc".repeat(4000)],
        ["q", "milk"],
      ]),
    );
    expect(read.query).toEqual({ ...defaults, search: "milk" });
    expect(read.codes).toEqual(["query-limit-exceeded", "query-limit-exceeded"]);
    expect(decode(new Map([["f", "x".repeat(GRID_URL_MAX_PARAM_LENGTH)]])).codes).toEqual(["query-invalid"]);
  });

  it("ignores an address of a version it does not know, with one warning", () => {
    expect(
      decode(
        new Map([
          ["v", "2"],
          ["q", "milk"],
        ]),
      ),
    ).toEqual({ query: defaults, codes: ["query-invalid"] });
  });

  it("round-trips any query the grid can run", () => {
    fc.assert(
      fc.property(sampleQueryArbitrary, fc.constantFrom("", "grid_"), (sample, prefix) => {
        const query = normalizeGridQuery(sample, catalog, defaults, createMemoryGridWarnings());
        expect(decode(encodeGridQueryParams(query, defaults, prefix), defaults, prefix)).toEqual({ query, codes: [] });
      }),
      { numRuns: 300 },
    );
  });
});
