// @vitest-environment jsdom
import {
  contract,
  type ErrorCode,
  type GeneratedRecord,
  gridContract,
  type GridPage,
  type GridQuery,
  type Page,
  type Todo,
  type TodoSort,
} from "@repo/contracts";
import type { GridLoadError, GridQuerySnapshot } from "@repo/ui-kit-logic";
import { describe, expect, it, vi } from "vite-plus/test";

import { clientConfig, FakeApi, failure, hold, success } from "../../../test/fake-api.js";
import { FakeTodoApi } from "../../../test/fake-todo-api.js";
import { page, todo } from "../../../test/fixtures.js";
import { createApiClient } from "../../api-client.js";
import type { Api } from "../../api.js";
import {
  createGridQueryAdapter,
  gridEndpointSource,
  type GridQuerySource,
  type GridReadOptions,
  type GridReadQuery,
  SERVER_GRID_CAPABILITIES,
} from "../grid-query-adapter.js";

const CAPABILITIES = { sorting: true, filtering: true, search: true, grouping: false, totals: true };
const seed = [todo(1), todo(2, { done: true }), todo(3), todo(4), todo(5)];
const TITLE: TodoSort = "title";

/** A grid query of todos on a numbered page. */
function todosQuery(pageIndex: number, pageSize = 2, changes: Partial<GridQuery> = {}): GridQuery {
  return { sorting: [], filter: null, search: "", grouping: [], pagination: { kind: "offset", pageIndex, pageSize }, ...changes };
}

/** A grid query of todos read by cursor. */
function cursorQuery(cursor: string | null): GridQuery {
  return { ...todosQuery(0), pagination: { kind: "cursor", cursor, pageSize: 2 } };
}

/** The search endpoint's read of a grid query: a numbered page or a cursor, the title search, and the first sort. */
function readTodos(api: Api, query: GridQuery, options: GridReadOptions): GridReadQuery<Page<Todo>> {
  const { pagination } = query;
  const sort = query.sorting.at(0);
  const order = sort === undefined ? {} : { sort: TITLE, order: sort.direction };
  const numbered = { page: pagination.kind === "offset" ? pagination.pageIndex + 1 : 1, ...order };
  const cursor = pagination.kind === "cursor" && pagination.cursor !== null ? { cursor: pagination.cursor } : {};
  const position = pagination.kind === "offset" ? numbered : cursor;
  return api.todos.search.queryOptions(
    { query: { limit: pagination.pageSize, ...position }, body: { text: query.search } },
    options,
  );
}

/** The grid page in a page of todos. */
function todosPage({ data, meta }: Page<Todo>): GridPage<Todo> {
  return { rows: data, total: meta.total ?? null, nextCursor: meta.nextCursor };
}

const source: GridQuerySource<Page<Todo>, Todo> = { read: readTodos, page: todosPage, capabilities: CAPABILITIES };

/** A client over a fake API, and the adapter. */
function setUp(changes: Partial<GridQuerySource<Page<Todo>, Todo>> = {}, api: FakeApi = new FakeTodoApi(seed)) {
  const client = createApiClient(clientConfig(api));
  return { api, client, port: createGridQueryAdapter(client, { ...source, ...changes }) };
}

const titles = (rows: readonly Todo[] | undefined): string[] => (rows ?? []).map(({ title }) => title);
const settle = async (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 10));

describe("createGridQueryAdapter: load", () => {
  it("reads a page with its total, and says what the endpoint does", async () => {
    const { port } = setUp();
    expect(port.capabilities).toEqual(CAPABILITIES);
    const result = await port.load(todosQuery(0), {});
    expect(result.ok && result.value.total).toBe(5);
    expect(titles(result.ok ? result.value.rows : undefined)).toEqual(["Todo 5", "Todo 4"]);
  });

  it("passes the query to the endpoint: search and order", async () => {
    const { port } = setUp();
    const sorted = todosQuery(0, 5, { sorting: [{ field: "title", direction: "asc", nulls: "last" }], search: "todo" });
    const result = await port.load(sorted, {});
    expect(titles(result.ok ? result.value.rows : undefined)).toEqual(["Todo 1", "Todo 2", "Todo 3", "Todo 4", "Todo 5"]);
  });

  it("fetches the next page ahead, so moving to it sends nothing, and stops at the last page", async () => {
    const { api, port } = setUp();
    await port.load(todosQuery(0), {});
    await vi.waitFor(() => expect(api.calls).toHaveLength(2));
    const next = await port.load(todosQuery(1), {});
    expect(titles(next.ok ? next.value.rows : undefined)).toEqual(["Todo 3", "Todo 2"]);
    await vi.waitFor(() => expect(api.calls).toHaveLength(3));
    await port.load(todosQuery(2), {});
    await settle();
    expect(api.calls).toHaveLength(3);
  });

  it("fetches nothing ahead when told not to", async () => {
    const { api, port } = setUp({ prefetchNext: false });
    await port.load(todosQuery(0), {});
    await settle();
    expect(api.calls).toHaveLength(1);
  });

  it("fetches the next page by its cursor, until there is none", async () => {
    const { api, port } = setUp();
    const first = await port.load(cursorQuery(null), {});
    expect(first.ok && first.value.nextCursor).toBe("2");
    await vi.waitFor(() => expect(api.calls).toHaveLength(2));
    await port.load(cursorQuery("4"), {});
    await settle();
    expect(api.calls).toHaveLength(3);
  });

  it("fetches ahead of an endpoint that does not count while the page is full", async () => {
    const { api, port } = setUp({ page: (output) => ({ ...todosPage(output), total: null }) });
    await port.load(todosQuery(0), {});
    await vi.waitFor(() => expect(api.calls).toHaveLength(2));
    await port.load(todosQuery(0, 10), {});
    await settle();
    expect(api.calls).toHaveLength(3);
  });

  it("says why a read failed, in the port's terms", async () => {
    const answers: [ErrorCode, GridLoadError["code"]][] = [
      ["FORBIDDEN", "forbidden"],
      ["UNAUTHENTICATED", "forbidden"],
      ["VALIDATION_FAILED", "invalid-query"],
      ["NOT_FOUND", "invalid-query"],
      ["INTERNAL_ERROR", "unavailable"],
    ];
    for (const [code, expected] of answers) {
      const { port } = setUp({ retry: 0 }, new FakeApi(() => failure(code, "No")));
      expect(await port.load(todosQuery(0), {})).toEqual({ ok: false, error: { code: expected, message: "No" } });
    }
  });

  it("refuses, without sending, a query the endpoint's contract refuses", async () => {
    const { api, port } = setUp();
    const result = await port.load(todosQuery(0, 5000), {});
    expect(result.ok ? null : result.error.code).toBe("invalid-query");
    expect(api.calls).toHaveLength(0);
  });

  it("tries a read that may pass again", async () => {
    let calls = 0;
    const api = new FakeApi(() =>
      ++calls === 1 ? failure("SERVICE_UNAVAILABLE") : success(contract.todos.search, page([todo(1)])),
    );
    const { port } = setUp({ retry: 1, prefetchNext: false }, api);
    const result = await port.load(todosQuery(0), {});
    expect(titles(result.ok ? result.value.rows : undefined)).toEqual(["Todo 1"]);
    expect(calls).toBe(2);
  });

  it("answers a cancelled load as aborted, before it is sent and while it waits", async () => {
    const before = new AbortController();
    before.abort();
    const { port } = setUp();
    expect(await port.load(todosQuery(0), { signal: before.signal })).toEqual({
      ok: false,
      error: { code: "aborted", message: "The load was cancelled" },
    });

    const held = hold<Response>();
    const waiting = setUp({}, new FakeApi(async () => held.promise));
    const during = new AbortController();
    const result = waiting.port.load(todosQuery(0), { signal: during.signal });
    await vi.waitFor(() => expect(waiting.api.calls).toHaveLength(1));
    during.abort();
    expect(await result).toEqual({ ok: false, error: { code: "aborted", message: "The load was cancelled" } });
  });

  it("calls a load that someone else cancelled unavailable", async () => {
    const held = hold<Response>();
    const { api, client, port } = setUp({}, new FakeApi(async () => held.promise));
    const result = port.load(todosQuery(0), {});
    await vi.waitFor(() => expect(api.calls).toHaveLength(1));
    await client.queryClient.cancelQueries();
    expect(await result).toMatchObject({ ok: false, error: { code: "unavailable" } });
  });
});

describe("createGridQueryAdapter: watch", () => {
  /** Collects every snapshot a watch pushes. */
  function collect(): { snapshots: GridQuerySnapshot<Todo>[]; listener: (snapshot: GridQuerySnapshot<Todo>) => void } {
    const snapshots: GridQuerySnapshot<Todo>[] = [];
    return { snapshots, listener: (snapshot) => snapshots.push(snapshot) };
  }

  it("loads, then keeps the previous page on screen, stale, while the next query loads", async () => {
    const { port } = setUp({ prefetchNext: false });
    const { snapshots, listener } = collect();
    const watch = port.watch(todosQuery(0), listener);
    expect(watch.current()).toMatchObject({ status: "loading", page: null, stale: false, error: null, updatedAt: null });
    await vi.waitFor(() => expect(watch.current().status).toBe("ready"));
    expect(titles(watch.current().page?.rows)).toEqual(["Todo 5", "Todo 4"]);
    expect(watch.current().updatedAt).toEqual(expect.any(Number));

    watch.update(todosQuery(1));
    expect(watch.current()).toMatchObject({ status: "ready", stale: true });
    expect(titles(watch.current().page?.rows)).toEqual(["Todo 5", "Todo 4"]);
    await vi.waitFor(() => expect(watch.current().stale).toBe(false));
    expect(titles(watch.current().page?.rows)).toEqual(["Todo 3", "Todo 2"]);
    expect(snapshots.length).toBeGreaterThan(1);
    watch.close();
  });

  it("marks a background read of the same query as refreshing", async () => {
    const { api, port } = setUp({ prefetchNext: false });
    const watch = port.watch(todosQuery(0), () => undefined);
    await vi.waitFor(() => expect(watch.current().status).toBe("ready"));
    watch.refresh();
    expect(watch.current()).toMatchObject({ refreshing: true, stale: false, status: "ready" });
    await vi.waitFor(() => expect(watch.current().refreshing).toBe(false));
    expect(api.calls).toHaveLength(2);
    watch.close();
  });

  it("fetches the page after a watched one ahead", async () => {
    const { api, port } = setUp();
    const watch = port.watch(todosQuery(0), () => undefined);
    await vi.waitFor(() => expect(api.calls).toHaveLength(2));
    watch.close();
  });

  it("reads again on an interval while watched, and stops when closed", async () => {
    const { api, port } = setUp({ prefetchNext: false, refreshEveryMs: 20 });
    const watch = port.watch(todosQuery(0), () => undefined);
    await vi.waitFor(() => expect(api.calls.length).toBeGreaterThanOrEqual(3));
    watch.close();
    const count = api.calls.length;
    await new Promise((resolve) => setTimeout(resolve, 60));
    expect(api.calls).toHaveLength(count);
  });

  it("reports an error, with no page before it", async () => {
    const { port } = setUp({ retry: 0 }, new FakeApi(() => failure("FORBIDDEN", "No")));
    const watch = port.watch(todosQuery(0), () => undefined);
    await vi.waitFor(() => expect(watch.current().status).toBe("error"));
    expect(watch.current()).toMatchObject({ page: null, error: { code: "forbidden", message: "No" } });
    watch.close();
  });
});

describe("gridEndpointSource", () => {
  const rows = [todo(1), todo(2)];

  it("reads the todos' grid endpoint with the grid query as its body, and its answer as the page", async () => {
    const api = new FakeApi(() => success(gridContract.todoGrid.page, { rows, total: 7, nextCursor: null }));
    const client = createApiClient(clientConfig(api));
    const port = createGridQueryAdapter(
      client,
      gridEndpointSource((calls) => calls.todoGrid.page, { prefetchNext: false }),
    );
    expect(port.capabilities).toEqual(SERVER_GRID_CAPABILITIES);
    const query = todosQuery(0, 2, { search: "milk" });
    expect(await port.load(query, {})).toEqual({ ok: true, value: { rows, total: 7, nextCursor: null } });
    expect(api.requests.at(0)).toMatchObject({ method: "QUERY", path: "/todos/grid", body: query });
  });

  it("serves any endpoint of that shape, such as the generated records, with the source's own settings", async () => {
    const record: GeneratedRecord = {
      id: "GR-0000001",
      index: 1,
      name: "Record 1",
      region: "APAC",
      status: "ACTIVE",
      amount: 100,
      quantity: 1,
      score: null,
      active: true,
      createdAt: 1,
    };
    const api = new FakeApi(() => success(gridContract.generatedRecords.page, { rows: [record], total: 1, nextCursor: null }));
    const capabilities = { ...SERVER_GRID_CAPABILITIES, totals: false };
    const port = createGridQueryAdapter(
      createApiClient(clientConfig(api)),
      gridEndpointSource((calls) => calls.generatedRecords.page, { capabilities }),
    );
    expect(port.capabilities).toEqual(capabilities);
    const result = await port.load(todosQuery(0), {});
    expect(result.ok && result.value.rows).toEqual([record]);
    expect(api.requests.at(0)?.path).toBe("/grid-fixtures/records");
  });
});

describe("createGridQueryAdapter: peek", () => {
  it("gives the page the cache holds for a query, without sending anything, and null before it is read", async () => {
    const { api, port } = setUp();
    expect(port.peek(todosQuery(0))).toBeNull();
    await port.load(todosQuery(0), {});
    const sent = api.calls.length;
    expect(titles(port.peek(todosQuery(0))?.rows)).toEqual(["Todo 5", "Todo 4"]);
    expect(port.peek(todosQuery(0))?.total).toBe(5);
    expect(api.calls.length).toBe(sent);
  });
});
