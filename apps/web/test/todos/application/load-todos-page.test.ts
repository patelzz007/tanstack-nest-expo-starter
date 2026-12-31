import type { ApiClient } from "@repo/query";
import { describe, expect, it } from "vite-plus/test";

import { failure, hold } from "../../../../../packages/query/test/fake-api";
import { DemoApi } from "../../../../../packages/query/test/stub-api";
import { loadTodosPage } from "../../../src/features/todos/application/load-todos-page";
import { toPageRequest } from "../../../src/features/todos/models/todos-search";
import { createTodoClient } from "../client";

/** A client on a fake API. */
function start(): { api: DemoApi; client: ApiClient } {
  const api = new DemoApi([]);
  return { api, client: createTodoClient(api).client };
}

describe("loadTodosPage", () => {
  it("waits for the todos but not for the health check, and sends the two apart", async () => {
    const { api, client } = start();
    api.healthGate = hold<undefined>();

    await loadTodosPage({ client, page: toPageRequest({ done: false }), isOpening: true });

    expect(client.queryClient.isFetching()).toBe(1);
    expect(api.requests.map(({ path }) => path)).toEqual(["/health", expect.stringContaining("/todos/search")]);
  });

  it("does not wait at all when only the filters change", async () => {
    const { client } = start();

    await loadTodosPage({ client, page: toPageRequest({}), isOpening: false });

    expect(client.queryClient.isFetching()).toBe(2);
  });

  it("leaves a failure to the page", async () => {
    const { api, client } = start();
    api.handler = (): Response => failure("NOT_FOUND");

    await expect(loadTodosPage({ client, page: toPageRequest({}), isOpening: true })).resolves.toBeUndefined();
  });
});
