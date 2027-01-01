import type { GridFilterGroup, GridQuery } from "@repo/contracts";
import { cleanup, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vite-plus/test";

import { FakeTodoApi } from "../../../../../../../packages/query/test/fake-todo-api";
import { todo } from "../../../../../../../packages/query/test/fixtures";
import { createTodoClient } from "../../../../../test/todos/client";
import { providersOf } from "../../../../../test/todos/providers";
import { useTodoServerExport } from "../export-todos";

const QUERY: GridQuery = {
  sorting: [],
  filter: {
    kind: "group",
    combinator: "and",
    children: [{ kind: "condition", field: "title", operator: "contains", value: "m" }],
  },
  search: "",
  pagination: { kind: "offset", pageIndex: 0, pageSize: 10 },
  grouping: [],
};

/** The screen's translation, here none: the filter goes as the grid says it. */
function sameFilter(filter: GridFilterGroup | null): GridFilterGroup | null {
  return filter;
}

afterEach(() => {
  cleanup();
});

describe("the todos' server export", () => {
  it("asks the API for the file, with the grid's signal when there is one, named as the grid says", async () => {
    const server = new FakeTodoApi([todo(1, { title: "Buy milk" })]);
    const { result } = renderHook(() => useTodoServerExport(sameFilter), {
      wrapper: providersOf(createTodoClient(server).client),
    });

    const { file } = await result.current({
      query: QUERY,
      columnIds: ["title", "secret"],
      fileName: "todos",
      signal: new AbortController().signal,
    });

    expect(file.name).toBe("todos.csv");
    expect(new TextDecoder().decode(file.bytes)).toBe("Title\nBuy milk");
    expect(server.calls.find(({ path }) => path === "/todos/grid/export")?.body).toMatchObject({
      filter: QUERY.filter,
      // No sort chosen is the table's own order, the newest first, as the list shows it; the file keeps it.
      sorting: [{ field: "createdAt", direction: "desc", nulls: "last" }],
      columns: [{ field: "title", header: "Title" }],
    });
    // Without a signal, the call cannot be cancelled, and the file is the same.
    const again = await result.current({ query: QUERY, columnIds: ["title"], fileName: "todos", signal: undefined });
    expect(again.file.name).toBe("todos.csv");
  });
});
