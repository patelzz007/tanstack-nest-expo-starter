// A server-backed Spreadsheet's query: which columns the server can order and test, and the grid query a sort, a
// filter and a search become. Formula columns are worked out in the browser, so they are never sent.
import { describe, expect, it } from "vite-plus/test";

import type { SpreadsheetColumn } from "../spreadsheet-model";
import {
  EMPTY_SPREADSHEET_QUERY,
  spreadsheetFieldOf,
  spreadsheetFilterCondition,
  spreadsheetFilterNumber,
  spreadsheetFilterOperators,
  SPREADSHEET_NO_CHOICE,
  spreadsheetFilterColumn,
  spreadsheetFilterNeedsNumber,
  spreadsheetGridQuery,
  spreadsheetQueryOptions,
  spreadsheetSortValue,
  spreadsheetWithFilterColumn,
  spreadsheetWithOperator,
  spreadsheetWithSort,
  type SpreadsheetQuery,
  type SpreadsheetQueryOptions,
} from "../spreadsheet-query";

interface Line {
  readonly item: string;
  readonly amount: number;
}

const COLUMNS: readonly SpreadsheetColumn<Line>[] = [
  { id: "item", header: "Item", accessor: (line) => line.item, type: "text" },
  { id: "amount", header: "Amount", accessor: (line) => line.amount, type: "number", field: "amountMinor" },
  { id: "due", header: "Due", accessor: () => null, type: "date" },
  { id: "total", header: "Total", accessor: (_line, position) => `=B${String(position.rowNumber)}`, formulas: true },
  { id: "note", header: "Note", accessor: () => null, field: null },
];

const ALL = { sorting: true, filtering: true, search: true, grouping: false, totals: false };
const OPTIONS: SpreadsheetQueryOptions = spreadsheetQueryOptions(COLUMNS, ALL);

describe("the columns the server can order and test", () => {
  it("reads a column's own id, its field, or nothing for a formula column or one with no field", () => {
    expect(COLUMNS.map(spreadsheetFieldOf)).toEqual(["item", "amountMinor", "due", null, null]);
    expect(spreadsheetFieldOf({ id: "calc", header: "Calc", accessor: () => 1, formulas: true, field: "calc" })).toBe("calc");
  });

  it("sorts every served column and filters only text and numbers", () => {
    expect(OPTIONS.sortable.map((column) => column.columnId)).toEqual(["item", "amount", "due"]);
    expect(OPTIONS.filterable.map((column) => [column.columnId, column.kind])).toEqual([
      ["item", "text"],
      ["amount", "number"],
    ]);
    expect(OPTIONS.search).toBe(true);
  });

  it("offers nothing the port cannot do", () => {
    const none = spreadsheetQueryOptions(COLUMNS, { ...ALL, sorting: false, filtering: false, search: false });
    expect(none).toEqual({ sortable: [], filterable: [], search: false });
  });

  it("offers the tests of each kind", () => {
    expect(spreadsheetFilterOperators("text")).toEqual(["contains", "eq"]);
    expect(spreadsheetFilterOperators("number")).toEqual(["eq", "gt", "lt"]);
  });
});

describe("a typed figure", () => {
  it("reads numbers with thousands commas, and nothing else", () => {
    expect(spreadsheetFilterNumber(" 1,200.5 ")).toBe(1200.5);
    expect(spreadsheetFilterNumber("")).toBeNull();
    expect(spreadsheetFilterNumber("abc")).toBeNull();
  });
});

describe("the filter as the server's condition", () => {
  const { filterable } = OPTIONS;

  it("tests text by containing or equalling the trimmed words", () => {
    expect(spreadsheetFilterCondition({ columnId: "item", operator: "contains", value: " rent " }, filterable)).toEqual({
      kind: "condition",
      field: "item",
      operator: "contains",
      value: "rent",
    });
    expect(spreadsheetFilterCondition({ columnId: "item", operator: "eq", value: "Rent" }, filterable)).toEqual({
      kind: "condition",
      field: "item",
      operator: "eq",
      value: "Rent",
    });
  });

  it("tests numbers on the column's field", () => {
    for (const operator of ["gt", "lt", "eq"] satisfies readonly ("gt" | "lt" | "eq")[]) {
      expect(spreadsheetFilterCondition({ columnId: "amount", operator, value: "1,000" }, filterable)).toEqual({
        kind: "condition",
        field: "amountMinor",
        operator,
        value: 1000,
      });
    }
    expect(spreadsheetFilterCondition({ columnId: "amount", operator: "contains", value: "5" }, filterable)).toEqual({
      kind: "condition",
      field: "amountMinor",
      operator: "eq",
      value: 5,
    });
  });

  it("sends nothing while the filter is not complete", () => {
    expect(spreadsheetFilterCondition(null, filterable)).toBeNull();
    expect(spreadsheetFilterCondition({ columnId: "item", operator: "contains", value: "  " }, filterable)).toBeNull();
    expect(spreadsheetFilterCondition({ columnId: "amount", operator: "gt", value: "lots" }, filterable)).toBeNull();
    expect(spreadsheetFilterCondition({ columnId: "total", operator: "eq", value: "1" }, filterable)).toBeNull();
  });
});

describe("the grid query", () => {
  it("asks for the first page in the server's order when nothing is picked", () => {
    expect(spreadsheetGridQuery(EMPTY_SPREADSHEET_QUERY, OPTIONS, 1000)).toEqual({
      sorting: [],
      filter: null,
      search: "",
      pagination: { kind: "offset", pageIndex: 0, pageSize: 1000 },
      grouping: [],
    });
  });

  it("carries the sort, the filter and the trimmed search", () => {
    const query = spreadsheetGridQuery(
      {
        sort: { columnId: "amount", direction: "desc" },
        filter: { columnId: "item", operator: "contains", value: "o" },
        search: " rent ",
      },
      OPTIONS,
      50,
    );
    expect(query.sorting).toEqual([{ field: "amountMinor", direction: "desc", nulls: "last" }]);
    expect(query.filter).toEqual({
      kind: "group",
      combinator: "and",
      children: [{ kind: "condition", field: "item", operator: "contains", value: "o" }],
    });
    expect(query.search).toBe("rent");
  });

  it("leaves out a sort on a column the server cannot order, and a search the port cannot run", () => {
    const query = spreadsheetGridQuery(
      { sort: { columnId: "total", direction: "asc" }, filter: null, search: "rent" },
      { ...OPTIONS, search: false },
      10,
    );
    expect(query.sorting).toEqual([]);
    expect(query.search).toBe("");
  });
});

describe("the menus' choices", () => {
  const { sortable, filterable } = OPTIONS;
  const itemFilter: SpreadsheetQuery = {
    ...EMPTY_SPREADSHEET_QUERY,
    filter: { columnId: "item", operator: "eq", value: "Rent" },
  };

  it("write a sort as its direction and column, and read it back", () => {
    expect(spreadsheetSortValue(null)).toBe(SPREADSHEET_NO_CHOICE);
    expect(spreadsheetSortValue({ columnId: "amount", direction: "desc" })).toBe("desc:amount");
    expect(spreadsheetWithSort(EMPTY_SPREADSHEET_QUERY, sortable, "desc:amount").sort).toEqual({
      columnId: "amount",
      direction: "desc",
    });
    expect(spreadsheetWithSort(EMPTY_SPREADSHEET_QUERY, sortable, "asc:item").sort).toEqual({
      columnId: "item",
      direction: "asc",
    });
  });

  it("read no choice, no value or an unknown column as no sort", () => {
    const sorted: SpreadsheetQuery = { ...EMPTY_SPREADSHEET_QUERY, sort: { columnId: "item", direction: "asc" } };
    for (const value of [SPREADSHEET_NO_CHOICE, null, "asc:total"]) {
      expect(spreadsheetWithSort(sorted, sortable, value).sort).toBeNull();
    }
  });

  it("pick a filter column with its kind's first test, keeping the words", () => {
    expect(spreadsheetWithFilterColumn(itemFilter, filterable, "amount").filter).toEqual({
      columnId: "amount",
      operator: "eq",
      value: "Rent",
    });
    expect(spreadsheetWithFilterColumn(EMPTY_SPREADSHEET_QUERY, filterable, "item").filter).toEqual({
      columnId: "item",
      operator: "contains",
      value: "",
    });
    expect(spreadsheetWithFilterColumn(itemFilter, filterable, null).filter).toBeNull();
  });

  it("change the test only to one the column offers", () => {
    expect(spreadsheetWithOperator(itemFilter, filterable, "contains").filter?.operator).toBe("contains");
    expect(spreadsheetWithOperator(itemFilter, filterable, "gt")).toBe(itemFilter);
    expect(spreadsheetWithOperator(itemFilter, filterable, null)).toBe(itemFilter);
    expect(spreadsheetWithOperator(EMPTY_SPREADSHEET_QUERY, filterable, "eq")).toBe(EMPTY_SPREADSHEET_QUERY);
  });

  it("find the filter's column, and say when a number column's words are no number", () => {
    expect(spreadsheetFilterColumn(itemFilter, filterable)?.field).toBe("item");
    expect(spreadsheetFilterColumn(EMPTY_SPREADSHEET_QUERY, filterable)).toBeUndefined();
    const amount = (value: string): SpreadsheetQuery => ({
      ...EMPTY_SPREADSHEET_QUERY,
      filter: { columnId: "amount", operator: "gt", value },
    });
    expect(spreadsheetFilterNeedsNumber(amount("lots"), filterable)).toBe(true);
    expect(spreadsheetFilterNeedsNumber(amount("12"), filterable)).toBe(false);
    expect(spreadsheetFilterNeedsNumber(amount(" "), filterable)).toBe(false);
    expect(spreadsheetFilterNeedsNumber(itemFilter, filterable)).toBe(false);
    expect(spreadsheetFilterNeedsNumber(EMPTY_SPREADSHEET_QUERY, filterable)).toBe(false);
  });
});
