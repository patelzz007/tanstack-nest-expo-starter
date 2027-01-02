import type { GridQuery } from "@repo/contracts";
import type { ApiClient } from "@repo/query";
import { describe, expect, it } from "vite-plus/test";

import { failure, hold } from "../../../../../../../packages/query/test/fake-api";
import { todo } from "../../../../../../../packages/query/test/fixtures";
import { DemoApi } from "../../../../../../../packages/query/test/stub-api";
import { createTodoClient } from "../../../../../test/todos/client";
import { loadTodosPage } from "../load-todos-page";
import { FIRST_TODO_GRID_QUERY } from "../todo-grid-query";

/** A client on a fake API. */
function start(): { api: DemoApi; client: ApiClient } {
  const api = new DemoApi([todo(1, { title: "Buy milk" })]);
  return { api, client: createTodoClient(api).client };
}

describe("loadTodosPage", () => {
  it("waits for the grid's first page and counts but not for the health check, and sends the two apart", async () => {
    const { api, client } = start();
    api.healthGate = hold<undefined>();

    await loadTodosPage({ client, gridQuery: FIRST_TODO_GRID_QUERY, isOpening: true });

    expect(client.queryClient.isFetching()).toBe(1);
    expect(api.requests.map(({ path }) => path)).toEqual(["/health", "/todos/grid", "/todos/grid/facets"]);
    expect(api.gridQueries).toEqual([FIRST_TODO_GRID_QUERY]);
    const [page] = client.cachedOutputs(client.api.todoGrid.page);
    expect(page?.rows.map(({ title }) => title)).toEqual(["Buy milk"]);
  });

  it("fetches a shared link's query, with the counts of what it matches", async () => {
    const { api, client } = start();
    const gridQuery: GridQuery = { ...FIRST_TODO_GRID_QUERY, search: "milk" };

    await loadTodosPage({ client, gridQuery, isOpening: true });

    expect(api.gridQueries).toEqual([gridQuery]);
    expect(api.calls.find(({ path }) => path === "/todos/grid/facets")?.body).toMatchObject({
      match: { filter: null, search: "milk" },
    });
  });

  it("does not wait at all when only the address changes", async () => {
    const { client } = start();

    await loadTodosPage({ client, gridQuery: FIRST_TODO_GRID_QUERY, isOpening: false });

    expect(client.queryClient.isFetching()).toBe(3);
  });

  it("leaves a failure to the page", async () => {
    const { api, client } = start();
    api.handler = (): Response => failure("NOT_FOUND");

    await expect(loadTodosPage({ client, gridQuery: FIRST_TODO_GRID_QUERY, isOpening: true })).resolves.toBeUndefined();
  });
});
