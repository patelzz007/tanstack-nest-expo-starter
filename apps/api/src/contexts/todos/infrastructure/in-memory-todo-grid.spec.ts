import { GRID_MAX_OUTCOME_ISSUES, type GridQuery } from "@repo/contracts";

import { MAX_OUTCOME_ISSUES } from "../application/todo-selection.js";
import { InMemoryTodoGrid } from "./in-memory-todo-grid.js";
import { InMemoryTodos } from "./in-memory-todos.js";
import type { TodoRecord } from "./todo-records.js";

const idOf = (index: number): string => `0b0f3f4e-6c1d-4d3a-9a53-${String(index).padStart(12, "0")}`;
const todoOf = (index: number, changes: Partial<TodoRecord> = {}): TodoRecord => ({
  id: idOf(index),
  title: `Todo ${index}`,
  done: false,
  createdAt: index,
  updatedAt: index,
  ...changes,
});
const query = (parts: Partial<GridQuery>): GridQuery => ({
  sorting: [],
  filter: null,
  search: "",
  pagination: { kind: "offset", pageIndex: 0, pageSize: 10 },
  grouping: [],
  ...parts,
});

describe("the todos' grid in memory", () => {
  const todos = new InMemoryTodos([todoOf(1, { locked: true }), todoOf(2, { locked: false }), todoOf(3, { done: true })]);
  const grid = new InMemoryTodoGrid(todos);
  const titles = (parts: Partial<GridQuery>): string[] => grid.page(query(parts)).rows.map(({ title }) => title);

  it("counts a todo that was never locked as not locked", () => {
    const unlocked = query({
      filter: {
        kind: "group",
        combinator: "and",
        children: [{ kind: "condition", field: "locked", operator: "eq", value: false }],
      },
    });

    expect(grid.page(unlocked).rows.map(({ id }) => id)).toEqual([idOf(3), idOf(2)]);
    expect(grid.facets({ match: { filter: null, search: "" }, fields: ["locked"] }).facets).toEqual([
      {
        field: "locked",
        values: [
          { value: false, count: 2 },
          { value: true, count: 1 },
        ],
        otherCount: 0,
      },
    ]);
  });

  it("writes a todo's status in the words the table shows, not true or false", () => {
    const table = grid.exportTable({
      sorting: [],
      filter: null,
      search: "",
      columns: [
        { field: "title", header: "Title" },
        { field: "done", header: "Status" },
      ],
      timeZone: "UTC",
    });
    expect([...table.rows]).toEqual([
      ["Todo 3", "Done"],
      ["Todo 2", "To do"],
      ["Todo 1", "To do"],
    ]);
  });

  it("groups the todos by whether they are done, and refuses a pivot, as a todo holds no number to aggregate", () => {
    const match = { filter: null, search: "" };
    const grouped = grid.analytics({
      kind: "groups",
      match,
      levels: [{ field: "done", sort: [] }],
      measures: [],
      rowSorting: [],
      grandTotal: false,
      expansion: { default: "collapsed", except: [] },
      pageSizes: [10],
      groupPageSizes: [],
      cursors: [],
    });
    expect(grouped).toMatchObject({ kind: "groups", rowCount: 3, childCount: 2 });
    expect(
      grouped.kind === "groups" && grouped.children.kind === "groups"
        ? grouped.children.groups.map(({ rowCount }) => rowCount)
        : [],
    ).toEqual([2, 1]);
    expect(() =>
      grid.analytics({
        kind: "pivot",
        match,
        groupBy: [{ field: "done", sort: { by: "key", direction: "asc", nulls: "last" } }],
        pivotBy: [{ field: "locked" }],
        measures: [{ id: "title", field: "title", aggregations: [{ aggregator: "sum" }] }],
        totals: { subtotals: true, grand: true },
        maxGroups: 100,
      }),
    ).toThrow("not valid");
  });

  it("gives the newest todos first when a grid asks for no order, and the order it asks for otherwise", () => {
    expect(titles({})).toEqual(["Todo 3", "Todo 2", "Todo 1"]);
    expect(titles({ sorting: [{ field: "title", direction: "asc", nulls: "last" }] })).toEqual(["Todo 1", "Todo 2", "Todo 3"]);
  });

  it("reads the list as it is at the moment of each call", () => {
    todos.delete(idOf(3));

    expect(grid.idsMatching({ filter: null, search: "todo" }).toSorted()).toEqual([idOf(1), idOf(2)]);
    expect([
      ...grid.exportTable({
        sorting: [],
        filter: null,
        search: "",
        columns: [{ field: "title", header: "Title" }],
        timeZone: "UTC",
      }).rows,
    ]).toEqual([["Todo 2"], ["Todo 1"]]);
  });
});

describe("the limits the application keeps a copy of", () => {
  it("names as many todos in an outcome as the contract allows", () => {
    expect(MAX_OUTCOME_ISSUES).toBe(GRID_MAX_OUTCOME_ISSUES);
  });
});
