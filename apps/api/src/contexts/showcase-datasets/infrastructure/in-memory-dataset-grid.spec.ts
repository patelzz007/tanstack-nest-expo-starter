import type { GridFilterGroup, GridQuery } from "@repo/contracts";
import { GridRefusal } from "@repo/grid-engine";

import { type DatasetField, ShowcaseDataset } from "../domain/showcase-dataset.js";
import { InMemoryDatasetGrid } from "./in-memory-dataset-grid.js";

/** A field of the test dataset. */
function field(name: string, kind: DatasetField["kind"], options: Partial<DatasetField> = {}): DatasetField {
  return {
    name,
    kind,
    nullable: false,
    sortable: true,
    searchable: false,
    facetable: false,
    editable: false,
    options: null,
    groupable: false,
    measure: null,
    ...options,
  };
}

const dataset = new ShowcaseDataset({
  id: "invoices",
  rowId: "id",
  fields: [
    field("id", "text"),
    field("customer", "text", { searchable: true }),
    field("risk", "text", { facetable: true, groupable: true }),
    field("amount", "number", { measure: { kind: "money", currency: "MYR" } }),
  ],
  rows: [
    { id: "INV-1", customer: "Avelo", risk: "low", amount: 300 },
    { id: "INV-2", customer: "Borin Tech", risk: "high", amount: 100 },
    { id: "INV-3", customer: "Cerith Tech", risk: "high", amount: 200 },
  ],
});

/** A query of the first page, with these parts replaced. */
function query(parts: Partial<GridQuery> = {}): GridQuery {
  return {
    sorting: [],
    filter: null,
    search: "",
    pagination: { kind: "offset", pageIndex: 0, pageSize: 10 },
    grouping: [],
    ...parts,
  };
}

describe("InMemoryDatasetGrid", () => {
  const grid = new InMemoryDatasetGrid();

  it("searches, sorts and pages the dataset's rows", () => {
    const page = grid.page(dataset, query({ search: "tech", sorting: [{ field: "amount", direction: "desc", nulls: "last" }] }));

    expect(page).toEqual({ rows: [dataset.rows().at(2), dataset.rows().at(1)], total: 2, nextCursor: null });
  });

  it("refuses a field the dataset does not list", () => {
    expect(() => grid.page(dataset, query({ sorting: [{ field: "secret", direction: "asc", nulls: "last" }] }))).toThrow(
      GridRefusal,
    );
  });

  it("groups the rows by a groupable field with the money sum of each group, and pivots them", () => {
    const match = { filter: null, search: "" };
    const grouped = grid.analytics(dataset, {
      kind: "groups",
      match,
      levels: [{ field: "risk", sort: [] }],
      measures: [{ id: "amount", field: "amount", aggregations: ["sum"], scale: 2, rounding: "half-even" }],
      rowSorting: [],
      grandTotal: true,
      expansion: { default: "collapsed", except: [] },
      pageSizes: [10, 10],
      cursors: [],
      groupPageSizes: [],
    });
    const pivot = grid.analytics(dataset, {
      kind: "pivot",
      match,
      groupBy: [{ field: "risk", sort: { by: "key", direction: "asc", nulls: "last" } }],
      pivotBy: [],
      measures: [{ id: "amount", field: "amount", aggregations: [{ aggregator: "sum" }] }],
      totals: { subtotals: false, grand: true },
      maxGroups: 10,
    });

    expect(grouped).toMatchObject({
      kind: "groups",
      rowCount: 3,
      childCount: 2,
      total: { aggregates: [{ measure: "amount", aggregator: "sum", value: { kind: "money", currency: "MYR", minor: "600" } }] },
    });
    expect(pivot).toMatchObject({ kind: "pivot", total: { rowCount: 3 } });
    expect(pivot.kind === "pivot" ? pivot.groups.map(({ path, rowCount }) => [path, rowCount]) : []).toEqual([
      [[{ kind: "value", value: "high" }], 2],
      [[{ kind: "value", value: "low" }], 1],
    ]);
  });

  it("counts the values of a facetable field among the matching rows", () => {
    expect(grid.facets(dataset, { match: { filter: null, search: "" }, fields: ["risk"] })).toEqual({
      facets: [
        {
          field: "risk",
          values: [
            { value: "high", count: 2 },
            { value: "low", count: 1 },
          ],
          otherCount: 0,
        },
      ],
    });
  });

  it("counts a field without its own filter, under the search and the other filters", () => {
    const filter: GridFilterGroup = {
      kind: "group",
      combinator: "and",
      children: [{ kind: "condition", field: "risk", operator: "eq", value: "low" }],
    };
    // risk = low matches INV-1 only, but the risk facet still counts every value a person could pick instead.
    expect(grid.facets(dataset, { match: { filter, search: "" }, fields: ["risk"] }).facets).toEqual([
      {
        field: "risk",
        values: [
          { value: "high", count: 2 },
          { value: "low", count: 1 },
        ],
        otherCount: 0,
      },
    ]);
    expect(grid.facets(dataset, { match: { filter, search: "avelo" }, fields: ["risk"] }).facets).toEqual([
      { field: "risk", values: [{ value: "low", count: 1 }], otherCount: 0 },
    ]);
  });

  it("refuses to count a field that is not facetable, naming each", () => {
    let refused: GridRefusal | undefined;
    try {
      grid.facets(dataset, { match: { filter: null, search: "" }, fields: ["risk", "customer", "amount"] });
    } catch (error) {
      if (error instanceof GridRefusal) refused = error;
    }

    expect(refused?.fieldErrors).toEqual({
      "body.fields": ["No column customer can be counted", "No column amount can be counted"],
    });
  });

  it("lists the ids of every row a filter and search match, and refuses a field the dataset does not list", () => {
    expect(grid.matchingIds(dataset, { filter: null, search: "tech" })).toEqual(["INV-2", "INV-3"]);
    expect(grid.matchingIds(dataset, { filter: null, search: "" })).toEqual(["INV-1", "INV-2", "INV-3"]);
    expect(() =>
      grid.matchingIds(dataset, {
        filter: {
          kind: "group",
          combinator: "and",
          children: [{ kind: "condition", field: "secret", operator: "eq", value: "x" }],
        },
        search: "",
      }),
    ).toThrow(GridRefusal);
  });

  it("exports every matching row in the columns asked for", () => {
    const sheet = grid.exportSheet(dataset, {
      sorting: [{ field: "customer", direction: "asc", nulls: "last" }],
      filter: null,
      search: "tech",
      columns: [{ field: "customer", header: "Customer" }],
      timeZone: "Asia/Kuala_Lumpur",
    });

    expect(sheet.columns).toEqual([{ header: "Customer", kind: "text", currency: null }]);
    expect([...sheet.rows]).toEqual([
      [{ text: "Borin Tech", value: "Borin Tech" }],
      [{ text: "Cerith Tech", value: "Cerith Tech" }],
    ]);
  });

  it("serves a dataset with a manual order in that order when no sort is asked, and by the sort asked otherwise", () => {
    const steps = new ShowcaseDataset({
      id: "steps",
      rowId: "id",
      orderField: "place",
      fields: [field("id", "text"), field("place", "number")],
      rows: [
        { id: "a", place: 2 },
        { id: "b", place: 1 },
      ],
    });
    const ids = (sorting: GridQuery["sorting"]): readonly string[] =>
      grid.page(steps, query({ sorting })).rows.map((row) => String(row["id"]));
    const sheet = grid.exportSheet(steps, {
      sorting: [],
      filter: null,
      search: "",
      columns: [{ field: "id", header: "Id" }],
      timeZone: "Asia/Kuala_Lumpur",
    });

    expect(ids([])).toEqual(["b", "a"]);
    expect(ids([{ field: "id", direction: "asc", nulls: "last" }])).toEqual(["a", "b"]);
    expect([...sheet.rows].map((cells) => cells.at(0)?.text)).toEqual(["b", "a"]);
  });

  it("reads a tree one level at a time, keeping the rows above a nested match", () => {
    const outline = new ShowcaseDataset({
      id: "outline",
      rowId: "id",
      parentField: "parentId",
      fields: [field("id", "text"), field("parentId", "text", { nullable: true }), field("title", "text", { searchable: true })],
      rows: [
        { id: "a", parentId: null, title: "Approach" },
        { id: "a-1", parentId: "a", title: "API documentation" },
        { id: "b", parentId: null, title: "Budget" },
      ],
    });
    const top = grid.page(outline, query({ search: "api" }));
    expect(top.rows).toEqual([{ id: "a", parentId: null, title: "Approach" }]);
    expect(top.tree).toEqual([{ childCount: 1, matched: false }]);
    expect(grid.page(outline, { ...query({ search: "api" }), parentId: "a" }).tree).toEqual([{ childCount: 0, matched: true }]);
    expect(() => grid.page(dataset, { ...query(), parentId: "INV-1" })).toThrow(GridRefusal);
  });
});
