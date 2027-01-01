import type { GridAllMatchingTarget } from "@repo/ui-kit-logic";
import { describe, expect, it } from "vite-plus/test";

import { todo } from "../../../../../../../packages/query/test/fixtures";
import type { TodosSearch } from "../../models/todos-search";
import { isSameSearch, STATUS_FILTER, toGridState, todosOfTarget, withGridChange } from "../table-query";

const milk = todo(1, { title: "Buy milk" });
const oats = todo(2, { title: "Buy oats" });

/** The address as its query string has it: without the parts that have no value. */
function toAddress(search: TodosSearch): object {
  return JSON.parse(JSON.stringify(search));
}

describe("the table's state for an address", () => {
  it("is the first page of ten, in the order the todos arrive, for the plain page", () => {
    expect(toGridState({}, 42, "")).toEqual({
      sorting: [],
      columnFilters: [],
      globalFilter: "",
      pagination: { kind: "offset", pageIndex: 0, pageSize: 10 },
    });
  });

  it("has the order, the filter, the search and the page of the address", () => {
    const search: TodosSearch = { text: "milk", done: true, sort: "title", order: "desc", page: 3, size: 20 };

    expect(toGridState(search, 100, "")).toEqual({
      sorting: [{ id: "title", desc: true }],
      columnFilters: [{ id: STATUS_FILTER.column, value: [STATUS_FILTER.done] }],
      globalFilter: "milk",
      pagination: { kind: "offset", pageIndex: 2, pageSize: 20 },
    });
    expect(toGridState({ done: false }, 0, "").columnFilters).toEqual([{ id: "done", value: ["to-do"] }]);
  });

  it("shows the last page for a page after it, as the API does", () => {
    expect(toGridState({ page: 7 }, 12, "").pagination).toEqual({ kind: "offset", pageIndex: 1, pageSize: 10 });
  });

  it.each([
    { name: "keeps a space that may start the next word", typed: "ann ", shown: "ann " },
    { name: "takes the address over another text", typed: "zebra", shown: "ann" },
  ])("$name", ({ typed, shown }) => {
    expect(toGridState({ text: "ann" }, 1, typed).globalFilter).toBe(shown);
  });
});

describe("the address after a change in the table", () => {
  const at: TodosSearch = { tab: "todos", text: "milk", done: false, sort: "title", order: "asc", page: 3, size: 20 };

  it("goes to another page and keeps the rest", () => {
    const change = withGridChange(at, { slice: "pagination", value: { kind: "offset", pageIndex: 4, pageSize: 20 } });

    expect(toAddress(change)).toEqual({ ...at, page: 5 });
  });

  it("starts at the first page with another page size", () => {
    const change = withGridChange(at, { slice: "pagination", value: { kind: "offset", pageIndex: 2, pageSize: 50 } });

    expect(toAddress(change)).toEqual({ ...at, page: undefined, size: 50 });
  });

  it("stays as it is for pages read by cursor, which the API does not give the todos in", () => {
    expect(withGridChange(at, { slice: "pagination", value: { kind: "cursor", cursor: null, pageSize: 20 } })).toEqual(
      withGridChange(at, { slice: "pagination", value: { kind: "offset", pageIndex: 2, pageSize: 20 } }),
    );
  });

  it.each([
    { name: "one column", sorting: [{ id: "updatedAt", desc: true }], order: { sort: "updatedAt", order: "desc" } },
    {
      name: "the last of several",
      sorting: [
        { id: "title", desc: false },
        { id: "done", desc: false },
      ],
      order: { sort: "done", order: "asc" },
    },
    { name: "none", sorting: [], order: {} },
    { name: "one the API cannot sort by", sorting: [{ id: "colour", desc: true }], order: { order: "desc" } },
  ])("sorts by $name, from the first page", ({ sorting, order }) => {
    const change = withGridChange(at, { slice: "sorting", value: sorting });

    expect(toAddress(change)).toEqual({ tab: "todos", text: "milk", done: false, size: 20, ...order });
  });

  it.each([
    { name: "the done", value: [STATUS_FILTER.done], done: true },
    { name: "the open", value: [STATUS_FILTER.toDo], done: false },
    { name: "all", value: undefined, done: undefined },
    { name: "all, for a choice that makes no sense", value: "done", done: undefined },
  ])("filters $name todos, from the first page", ({ value, done }) => {
    const filters = value === undefined ? [] : [{ id: STATUS_FILTER.column, value }];
    const change = withGridChange(at, { slice: "columnFilters", value: filters });

    expect(toAddress(change)).toEqual(toAddress({ ...at, done, page: undefined }));
  });

  it("searches for the text without the spaces around it, cut to what the API takes, from the first page", () => {
    expect(withGridChange(at, { slice: "globalFilter", value: " oat " })).toMatchObject({ text: "oat", page: undefined });
    expect(withGridChange(at, { slice: "globalFilter", value: "x".repeat(250) }).text).toBe("x".repeat(200));
    expect(withGridChange(at, { slice: "globalFilter", value: "" }).text).toBeUndefined();
  });
});

describe("two addresses", () => {
  it("are the same when they differ only in what is the same without it", () => {
    expect(isSameSearch({ text: "milk", page: 1 }, { text: "milk", size: 10 })).toBe(true);
    expect(isSameSearch({ text: "milk" }, { text: "milk", page: 2 })).toBe(false);
  });
});

describe("the todos of a bulk action", () => {
  it("are the selected ones on screen, in the order of the table", () => {
    expect(todosOfTarget({ kind: "rows", rowIds: [oats.id, milk.id, "gone"] }, [milk, oats])).toEqual([milk, oats]);
  });

  it("are none to name for every todo that matches", () => {
    const target: GridAllMatchingTarget = {
      kind: "all-matching",
      queryKey: "key",
      excludedRowIds: [],
      count: 2,
      filter: null,
      search: "",
    };

    expect(todosOfTarget(target, [milk, oats])).toBeNull();
  });
});
