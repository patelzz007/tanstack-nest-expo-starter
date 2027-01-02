import type { GridPage, GridQuery, Todo, TodoChange } from "@repo/contracts";
import type { ApiClient } from "@repo/query";
import { describe, expect, it } from "vite-plus/test";

import { FakeTodoApi } from "../../../../../../../packages/query/test/fake-todo-api";
import { todo } from "../../../../../../../packages/query/test/fixtures";
import { createTodoClient } from "../../../../../test/todos/client";
import { applyTodoChange } from "../todo-cache";
import { FIRST_TODO_GRID_QUERY } from "../todo-grid-query";

const milk = todo(2, { title: "Buy milk" });
const oats = todo(1, { title: "Buy oats" });
const water = todo(3, { title: "Water the plants" });

/** A page of the grid. */
function gridPage(rows: Todo[], total: number | null = rows.length): GridPage<Todo> {
  return { rows, total, nextCursor: null };
}

/** The grid's cached page of `query`, after a client with `cached` in its cache was told of `change`. */
function afterChange(query: GridQuery, cached: GridPage<Todo>, change: TodoChange): GridPage<Todo> | undefined {
  const { client } = createTodoClient(new FakeTodoApi([]));
  const key = client.api.todoGrid.page.queryKey({ body: query });
  client.queryClient.setQueryData(key, cached);
  client.writeServerData((cache): void => applyTodoChange(cache, client.api, change));
  return readPage(client, query);
}

/** The grid's cached page of `query`. */
function readPage(client: ApiClient, query: GridQuery): GridPage<Todo> | undefined {
  return client.queryClient.getQueryData(client.api.todoGrid.page.queryKey({ body: query }));
}

const created: TodoChange = { type: "todo.created.v1", todo: water };

describe("a new todo on the grid's cached pages", () => {
  it("goes on the first page of every todo in the API's order, which keeps its size", () => {
    const small = { ...FIRST_TODO_GRID_QUERY, pagination: { kind: "offset", pageIndex: 0, pageSize: 2 } } satisfies GridQuery;
    expect(afterChange(small, gridPage([milk, oats], 5), created)).toEqual(gridPage([water, milk], 6));
    const byCursor = { ...FIRST_TODO_GRID_QUERY, pagination: { kind: "cursor", cursor: null, pageSize: 10 } } satisfies GridQuery;
    expect(afterChange(byCursor, gridPage([milk], null), created)).toEqual(gridPage([water, milk], null));
    const found = { ...FIRST_TODO_GRID_QUERY, search: " WATER " };
    expect(afterChange(found, gridPage([]), created)?.rows).toEqual([water]);
  });

  it("is left to the next fetch on a later page, in another order, under a filter or a search it does not match", () => {
    const queries: GridQuery[] = [
      { ...FIRST_TODO_GRID_QUERY, pagination: { kind: "offset", pageIndex: 1, pageSize: 10 } },
      { ...FIRST_TODO_GRID_QUERY, pagination: { kind: "cursor", cursor: "next", pageSize: 10 } },
      { ...FIRST_TODO_GRID_QUERY, sorting: [{ field: "title", direction: "asc", nulls: "last" }] },
      {
        ...FIRST_TODO_GRID_QUERY,
        filter: {
          kind: "group",
          combinator: "and",
          children: [{ kind: "condition", field: "done", operator: "eq", value: true }],
        },
      },
      { ...FIRST_TODO_GRID_QUERY, search: "milk" },
    ];
    for (const query of queries) expect(afterChange(query, gridPage([milk]), created)).toEqual(gridPage([milk]));
  });

  it("is not added twice", () => {
    expect(afterChange(FIRST_TODO_GRID_QUERY, gridPage([water, milk]), created)).toEqual(gridPage([water, milk]));
  });
});

describe("a changed or removed todo on the grid's cached pages", () => {
  it("changes in its place", () => {
    const renamed: TodoChange = { type: "todo.updated.v1", todo: { ...oats, title: "Buy more oats" } };
    expect(afterChange(FIRST_TODO_GRID_QUERY, gridPage([milk, oats]), renamed)?.rows).toEqual([
      milk,
      { ...oats, title: "Buy more oats" },
    ]);
  });

  it("goes, and the count with it when there is one", () => {
    const removed: TodoChange = { type: "todo.removed.v1", id: milk.id };
    expect(afterChange(FIRST_TODO_GRID_QUERY, gridPage([milk, oats], 7), removed)).toEqual(gridPage([oats], 6));
    expect(afterChange(FIRST_TODO_GRID_QUERY, gridPage([milk, oats], null), removed)).toEqual(gridPage([oats], null));
  });
});
