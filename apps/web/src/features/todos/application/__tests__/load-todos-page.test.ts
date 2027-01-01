import type { ApiClient } from "@repo/query";
import { describe, expect, it } from "vite-plus/test";

import { failure, hold } from "../../../../../../../packages/query/test/fake-api";
import { todo } from "../../../../../../../packages/query/test/fixtures";
import { createTodoClient } from "../../../../../test/todos/client";
import { FakeTodoGridApi } from "../../../../../test/todos/fake-todo-grid-api";
import { loadTodosPage } from "../load-todos-page";
import { FIRST_TODO_GRID_QUERY } from "../todo-grid-query";

/** A client on a fake API. */
function start(): { api: FakeTodoGridApi; client: ApiClient } {
  const api = new FakeTodoGridApi([todo(1, { title: "Buy milk" })]);
  return { api, client: createTodoClient(api).client };
}

describe("loadTodosPage", () => {
  it("waits for the grid's first page and counts but not for the health check, and sends the two apart", async () => {
    const { api, client } = start();
    api.healthGate = hold<undefined>();

    await loadTodosPage({ client, hasGridQuery: false, isOpening: true });

    expect(client.queryClient.isFetching()).toBe(1);
    expect(api.requests.map(({ path }) => path)).toEqual(["/health", "/todos/grid", "/todos/grid/facets"]);
    expect(api.gridQueries).toEqual([FIRST_TODO_GRID_QUERY]);
    const [page] = client.cachedOutputs(client.api.todoGrid.page);
    expect(page?.rows.map(({ title }) => title)).toEqual(["Buy milk"]);
  });

  it("leaves a query of the address to the grid, which reads it in the browser", async () => {
    const { api, client } = start();

    await loadTodosPage({ client, hasGridQuery: true, isOpening: true });

    expect(api.gridQueries).toEqual([]);
  });

  it("does not wait at all when only the address changes", async () => {
    const { client } = start();

    await loadTodosPage({ client, hasGridQuery: false, isOpening: false });

    expect(client.queryClient.isFetching()).toBe(3);
  });

  it("leaves a failure to the page", async () => {
    const { api, client } = start();
    api.handler = (): Response => failure("NOT_FOUND");

    await expect(loadTodosPage({ client, hasGridQuery: false, isOpening: true })).resolves.toBeUndefined();
  });
});
