import type { AdminClient } from "@repo/query/admin";
import { describe, expect, it } from "vite-plus/test";

import { failure, hold } from "../../../../../packages/query/test/fake-api";
import { DemoApi } from "../../../../../packages/query/test/stub-api";
import { loadTodosPage } from "../../../src/features/todos/application/load-todos-page";
import { toPageLoad, type TodosTab } from "../../../src/features/todos/models/todos-search";
import { createTodoClient } from "../client";
import { FakeAdminApi } from "../fake-admin-api";

/** A client on a fake API. */
function start(): { api: DemoApi; client: AdminClient } {
  const api = new DemoApi([]);
  FakeAdminApi.addTo(api);
  return { api, client: createTodoClient(api).client };
}

describe("loadTodosPage", () => {
  it("waits for the todos but not for the health check, and sends the two apart", async () => {
    const { api, client } = start();
    api.healthGate = hold<undefined>();

    await loadTodosPage({ client, ...toPageLoad({ tab: "todos", done: false }), isOpening: true });

    expect(client.queryClient.isFetching()).toBe(1);
    expect(api.requests.map(({ path }) => path)).toEqual([
      "/health",
      "/admin/overview",
      expect.stringContaining("/todos/search"),
    ]);
  });

  it("does not wait at all when only the filters change", async () => {
    const { client } = start();

    await loadTodosPage({ client, ...toPageLoad({}), isOpening: false });

    expect(client.queryClient.isFetching()).toBe(3);
  });

  it.each<{ tab: TodosTab | undefined; asks: string }>([
    { tab: undefined, asks: "/admin/activity" },
    { tab: "activity", asks: "/admin/activity" },
    { tab: "trash", asks: "/admin/trash" },
    { tab: "todos", asks: "/todos" },
  ])("fetches only what the tab $tab shows, besides the numbers", async ({ tab, asks }) => {
    const { api, client } = start();

    await loadTodosPage({ client, ...toPageLoad({ tab }), isOpening: true });

    const paths = api.requests.map(({ path }) => new URL(path, "https://api.test").pathname);
    expect(paths).toEqual(["/health", "/admin/overview", asks]);
    expect(client.queryClient.getQueryCache().findAll({ predicate: ({ state }) => state.status === "error" })).toEqual([]);
  });

  it("leaves a failure to the page", async () => {
    const { api, client } = start();
    api.handler = (): Response => failure("NOT_FOUND");

    await expect(loadTodosPage({ client, ...toPageLoad({}), isOpening: true })).resolves.toBeUndefined();
  });
});
