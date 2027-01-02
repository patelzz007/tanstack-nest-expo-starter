import type { GridFilterGroup, GridQuery } from "@repo/contracts";
import { encodeGridQueryParams } from "@repo/ui-kit-logic";
import { describe, expect, it } from "vite-plus/test";

import { FIRST_TODO_GRID_QUERY } from "../../application/todo-grid-query";
import { TODO_GRID_FIELDS, todoGridQueryOf } from "../todo-grid-address";

const done: GridFilterGroup = {
  kind: "group",
  combinator: "and",
  children: [{ kind: "condition", field: "done", operator: "eq", value: true }],
};

describe("todoGridQueryOf", () => {
  it("names the table's four columns, and reads no row", () => {
    expect(TODO_GRID_FIELDS.map(({ id, read }) => [id, read(null)])).toEqual([
      ["title", null],
      ["done", null],
      ["createdAt", null],
      ["updatedAt", null],
    ]);
  });

  it("is the first query for an address without the grid's parameters", () => {
    expect(todoGridQueryOf(new Map())).toEqual(FIRST_TODO_GRID_QUERY);
  });

  it("reads a shared link as the table does: status as a boolean, the search trimmed and empty values last", () => {
    const linked: GridQuery = {
      ...FIRST_TODO_GRID_QUERY,
      sorting: [{ field: "title", direction: "desc", nulls: "first" }],
      filter: done,
      search: " milk ",
      pagination: { kind: "offset", pageIndex: 1, pageSize: 20 },
    };
    expect(todoGridQueryOf(encodeGridQueryParams(linked, FIRST_TODO_GRID_QUERY))).toEqual({
      ...linked,
      sorting: [{ field: "title", direction: "desc", nulls: "last" }],
      search: "milk",
    });
  });

  it("drops a sort by a field the table does not have, as the table does", () => {
    const params = new Map([
      ["v", "1"],
      ["sort", "colour:asc:last"],
    ]);
    expect(todoGridQueryOf(params)).toEqual(FIRST_TODO_GRID_QUERY);
  });
});
