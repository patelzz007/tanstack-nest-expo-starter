import {
  GRID_FILTER_MAX_CHILDREN,
  GRID_MAX_FACET_FIELDS,
  GRID_MAX_SEARCH_LENGTH,
  GRID_MAX_SORTS,
  type GridFilterGroup,
  type GridQuery,
} from "@repo/contracts";

import {
  dataTableFacetRequestOf,
  dataTableFilterOf,
  dataTableMatchKeyOf,
  dataTableQueryOf,
  dataTableSearchOf,
  dataTableSortsOf,
  type DataTableQueryState,
} from "../data-table-query";

/** Each column's server field: `amount` reads `amountSen`, the rest their own id. */
function fieldOf(columnId: string): string {
  return columnId === "amount" ? "amountSen" : columnId;
}

const STATE: DataTableQueryState = {
  sorting: [],
  filters: new Map(),
  baseFilter: null,
  search: "",
  paging: "pages",
  pageIndex: 0,
  pageSize: 10,
  cursor: null,
};

describe("dataTableSortsOf", () => {
  it("sorts by each column's server field, empty values last in either direction", () => {
    expect(
      dataTableSortsOf(
        [
          { id: "amount", desc: true },
          { id: "merchant", desc: false },
        ],
        fieldOf,
      ),
    ).toEqual([
      { field: "amountSen", direction: "desc", nulls: "last" },
      { field: "merchant", direction: "asc", nulls: "last" },
    ]);
  });

  it("leaves out a field the contract refuses, and sorts past its limit", () => {
    const many = Array.from({ length: GRID_MAX_SORTS + 2 }, (_, index) => ({ id: `c${String(index)}`, desc: false }));

    expect(dataTableSortsOf([{ id: "", desc: false }], fieldOf)).toEqual([]);
    expect(dataTableSortsOf(many, fieldOf)).toHaveLength(GRID_MAX_SORTS);
  });
});

describe("dataTableFilterOf", () => {
  it("joins the picked choices into one `and` group of equality tests", () => {
    expect(
      dataTableFilterOf(
        new Map([
          ["status", "paid"],
          ["region", "APAC"],
        ]),
      ),
    ).toEqual({
      kind: "group",
      combinator: "and",
      children: [
        { kind: "condition", field: "status", operator: "eq", value: "paid" },
        { kind: "condition", field: "region", operator: "eq", value: "APAC" },
      ],
    });
  });

  const BASE: GridFilterGroup = {
    kind: "group",
    combinator: "or",
    children: [{ kind: "condition", field: "region", operator: "eq", value: "APAC" }],
  };

  it("joins the caller's own filter to the choices with AND, or sends it alone", () => {
    expect(dataTableFilterOf(new Map(), BASE)).toBe(BASE);
    expect(dataTableFilterOf(new Map([["status", "paid"]]), BASE)).toEqual({
      kind: "group",
      combinator: "and",
      children: [{ kind: "condition", field: "status", operator: "eq", value: "paid" }, BASE],
    });
  });

  it("sends the choices alone when the join is past what a query carries", () => {
    const choices = new Map(
      Array.from({ length: GRID_FILTER_MAX_CHILDREN }, (_, index): [string, string] => [`f${String(index)}`, "x"]),
    );

    expect(dataTableFilterOf(choices, BASE)?.children).toHaveLength(GRID_FILTER_MAX_CHILDREN);
  });

  it("is null when nothing is picked, or only what the contract refuses", () => {
    expect(dataTableFilterOf(new Map())).toBeNull();
    expect(dataTableFilterOf(new Map([["", "paid"]]))).toBeNull();
  });
});

describe("dataTableSearchOf", () => {
  it("trims the search", () => {
    expect(dataTableSearchOf("  acme  ")).toBe("acme");
  });

  it("cuts a long search on a whole character, never through a surrogate pair", () => {
    const long = "a".repeat(GRID_MAX_SEARCH_LENGTH + 5);
    const pairAtTheEdge = `${"a".repeat(GRID_MAX_SEARCH_LENGTH - 1)}😀b`;

    expect(dataTableSearchOf(long)).toHaveLength(GRID_MAX_SEARCH_LENGTH);
    expect(dataTableSearchOf(pairAtTheEdge)).toBe("a".repeat(GRID_MAX_SEARCH_LENGTH - 1));
  });
});

describe("dataTableQueryOf", () => {
  it("asks for a numbered page, never grouped", () => {
    const query = dataTableQueryOf(
      {
        ...STATE,
        sorting: [{ id: "amount", desc: false }],
        filters: new Map([["status", "paid"]]),
        search: " bak ",
        pageIndex: 2,
      },
      fieldOf,
    );

    expect(query).toEqual({
      sorting: [{ field: "amountSen", direction: "asc", nulls: "last" }],
      filter: {
        kind: "group",
        combinator: "and",
        children: [{ kind: "condition", field: "status", operator: "eq", value: "paid" }],
      },
      search: "bak",
      pagination: { kind: "offset", pageIndex: 2, pageSize: 10 },
      grouping: [],
    });
  });

  it("asks an infinite list's next page by its cursor", () => {
    expect(dataTableQueryOf({ ...STATE, paging: "infinite", cursor: "c2" }, fieldOf).pagination).toEqual({
      kind: "cursor",
      cursor: "c2",
      pageSize: 10,
    });
  });
});

describe("dataTableMatchKeyOf", () => {
  it("names the rows matched: the filter and search, not the sort or the page", () => {
    const first = dataTableQueryOf(STATE, fieldOf);
    const sortedAndPaged = dataTableQueryOf({ ...STATE, sorting: [{ id: "id", desc: true }], pageIndex: 4 }, fieldOf);
    const searched = dataTableQueryOf({ ...STATE, search: "acme" }, fieldOf);

    expect(dataTableMatchKeyOf(sortedAndPaged)).toBe(dataTableMatchKeyOf(first));
    expect(dataTableMatchKeyOf(searched)).not.toBe(dataTableMatchKeyOf(first));
  });
});

describe("dataTableFacetRequestOf", () => {
  const query: GridQuery = dataTableQueryOf({ ...STATE, search: "acme", filters: new Map([["status", "paid"]]) }, fieldOf);

  it("counts each field once among the rows the query matches", () => {
    expect(dataTableFacetRequestOf(query, ["status", "region", "status", ""])).toEqual({
      match: { filter: query.filter, search: "acme" },
      fields: ["status", "region"],
    });
  });

  it("is null with nothing to count, and counts at most the contract's fields", () => {
    const many = Array.from({ length: GRID_MAX_FACET_FIELDS + 3 }, (_, index) => `f${String(index)}`);

    expect(dataTableFacetRequestOf(query, [])).toBeNull();
    expect(dataTableFacetRequestOf(query, [""])).toBeNull();
    expect(dataTableFacetRequestOf(query, many)?.fields).toHaveLength(GRID_MAX_FACET_FIELDS);
  });
});
