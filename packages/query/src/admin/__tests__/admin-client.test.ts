import { contract, type Todo } from "@repo/contracts";
import { type Activity, adminContract, type TodoOverview, type TrashedTodo } from "@repo/contracts/admin";
import { InfiniteQueryObserver, MutationObserver, onlineManager, type QueryKey, QueryObserver } from "@tanstack/react-query";
import { afterEach, describe, expect, expectTypeOf, it, vi } from "vite-plus/test";

import { clientConfig, FakeApi, failure, type Handler, type Held, hold, success } from "../../../test/fake-api.js";
import { FakeStream } from "../../../test/fake-stream.js";
import { page, todo, uuid } from "../../../test/fixtures.js";
import { createApiClient, type RequestError } from "../../index.js";
import type { ChangeFailure } from "../../ports.js";
import { type AdminClient, createAdminClient } from "../index.js";

const { admin } = adminContract;
const { todos } = contract;
const params = { id: uuid(1) };

const OVERVIEW: TodoOverview = { total: 1, open: 1, done: 0, locked: 0, trashed: 0, completionRate: 0, addedPerDay: [] };

/** One entry of the log. */
function activity(id: number): Activity {
  return { id, action: "created", at: id, todo: { id: uuid(id), title: `Todo ${id}`, done: false }, previous: null };
}

/** Answers every admin call, and the public ones these tests make. */
const answer: Handler = ({ method, path }) => {
  const { pathname, searchParams } = new URL(path, "https://api.test");
  if (pathname === "/admin/overview") return success(admin.overview, OVERVIEW);
  if (pathname === "/admin/activity") {
    return searchParams.has("cursor")
      ? success(admin.activity, { data: [activity(1)], meta: { nextCursor: null, limit: 20 } })
      : success(admin.activity, { data: [activity(2)], meta: { nextCursor: "older", limit: 20 } });
  }
  if (pathname === "/admin/trash") {
    return success(admin.trash, { data: [{ ...todo(1), deletedAt: 9 }], meta: { nextCursor: null, limit: 20 } });
  }
  if (pathname === "/admin/reset") return success(admin.reset, { total: 30 });
  if (pathname.startsWith("/admin/trash/") && method === "DELETE") return success(admin.purge, params);
  if (pathname.startsWith("/admin/")) return success(admin.lock, todo(1, { locked: method === "PUT" }));
  if (pathname === "/todos") return success(todos.list, page([todo(1)]));
  return success(todos.update, todo(1, { done: true }));
};

interface Setup extends AdminClient {
  readonly server: FakeApi;
  readonly failures: ChangeFailure[];
}

/** An admin client on a fake API. */
function setUp(handler: Handler = answer): Setup {
  const server = new FakeApi(handler);
  const failures: ChangeFailure[] = [];
  return {
    server,
    failures,
    ...createAdminClient({ ...clientConfig(server), onChangeFailed: (failed) => failures.push(failed) }),
  };
}

/** Which of the results on screen are out of date. */
function outdated({ queryClient }: Setup): QueryKey[] {
  return queryClient
    .getQueryCache()
    .findAll({ stale: true })
    .map(({ queryKey }) => queryKey.slice(0, 2));
}

/** Puts one result of each resource in the cache. */
function fill({ api, adminApi, queryClient }: Setup): void {
  queryClient.setQueryData(api.todos.list.queryKey(), page([todo(1)]));
  queryClient.setQueryData(adminApi.overview.queryKey(), OVERVIEW);
  queryClient.setQueryData(api.health.check.queryKey(), { status: "ok", uptime: 1, timestamp: 1 });
}

afterEach(() => {
  onlineManager.setOnline(true);
  vi.useRealTimers();
});

describe("reading", () => {
  it("calls every endpoint by name", async () => {
    const { server, adminApi } = setUp();

    expect(await adminApi.overview.call()).toEqual(OVERVIEW);
    expect((await adminApi.trash.call({ query: { limit: 5 } })).data).toEqual([{ ...todo(1), deletedAt: 9 }]);
    expect(await adminApi.restore.call({ params })).toMatchObject({ id: params.id });
    expect(await adminApi.purge.call({ params })).toEqual(params);
    expect((await adminApi.lock.call({ params })).locked).toBe(true);
    expect((await adminApi.unlock.call({ params })).locked).toBe(false);
    expect(await adminApi.reset.call()).toEqual({ total: 30 });

    expect(server.log).toEqual([
      "GET /admin/overview",
      "GET /admin/trash?limit=5",
      `PUT /admin/trash/${params.id}/restore`,
      `DELETE /admin/trash/${params.id}`,
      `PUT /admin/todos/${params.id}/lock`,
      `DELETE /admin/todos/${params.id}/lock`,
      "PUT /admin/reset",
    ]);
  });

  it("reads the activity page by page", async () => {
    const { server, adminApi, queryClient } = setUp();
    const observer = new InfiniteQueryObserver(queryClient, adminApi.activity.infiniteQueryOptions());
    const stop = observer.subscribe(() => undefined);
    await expect.poll(() => observer.getCurrentResult().hasNextPage).toBe(true);

    await observer.fetchNextPage();

    const { data, hasNextPage } = observer.getCurrentResult();
    expect(data?.pages.flatMap((part) => part.data.map(({ id }) => id))).toEqual([2, 1]);
    expect(hasNextPage).toBe(false);
    expect(server.log).toEqual(["GET /admin/activity?limit=20", "GET /admin/activity?limit=20&cursor=older"]);
    stop();
  });

  it("sends admin calls on their own, because a batch may not hold them", async () => {
    const { server, api, adminApi } = setUp();

    await Promise.all([
      adminApi.overview.call(),
      adminApi.trash.call(undefined, { batch: true }),
      api.todos.list.call(),
      api.todos.list.call({ query: { limit: 1 } }),
    ]);

    expect(server.requests.map(({ path }) => path).toSorted()).toEqual(["/admin/overview", "/admin/trash?limit=20", "/batch"]);
  });

  it("types its calls", () => {
    const { adminApi } = setUp();

    expectTypeOf(adminApi.overview.call).returns.resolves.toEqualTypeOf<TodoOverview>();
    expectTypeOf(adminApi.trash.call).returns.resolves.toExtend<{ data: TrashedTodo[] }>();
    expectTypeOf(adminApi.lock.call).returns.resolves.toEqualTypeOf<Todo>();
    expect(adminApi.pathKey()).toEqual(["admin"]);
    expect(createApiClient(clientConfig(new FakeApi(answer)))).not.toHaveProperty("adminApi");
  });
});

describe("after a change", () => {
  it("makes the todos and the admin data out of date, whichever side the change was on", async () => {
    const byAdmin = setUp();
    fill(byAdmin);
    expect(outdated(byAdmin)).toEqual([]);
    await new MutationObserver(byAdmin.queryClient, byAdmin.adminApi.lock.mutationOptions()).mutate({ params });
    expect(outdated(byAdmin)).toEqual([
      ["todos", "list"],
      ["admin", "overview"],
    ]);

    const byAnyone = setUp();
    fill(byAnyone);
    await new MutationObserver(byAnyone.queryClient, byAnyone.api.todos.update.mutationOptions()).mutate({
      params,
      body: { done: true },
    });
    expect(outdated(byAnyone)).toEqual([
      ["todos", "list"],
      ["admin", "overview"],
    ]);
  });

  it("fetches once, when the last change of either side has settled", async () => {
    const held: Held<Response> = hold();
    const { server, api, adminApi, queryClient } = setUp((call) => (call.path === "/admin/reset" ? held.promise : answer(call)));
    const observer = new QueryObserver(queryClient, adminApi.overview.queryOptions());
    const stop = observer.subscribe(() => undefined);
    await expect.poll(() => observer.getCurrentResult().isSuccess).toBe(true);
    const reads = (): number => server.log.filter((line) => line === "GET /admin/overview").length;

    const reset = new MutationObserver(queryClient, adminApi.reset.mutationOptions()).mutate({});
    await new MutationObserver(queryClient, api.todos.update.mutationOptions()).mutate({ params, body: { done: true } });
    expect(reads()).toBe(1);

    held.resolve(success(admin.reset, { total: 30 }));
    await reset;
    await expect.poll(reads).toBe(2);
    stop();
  });

  it("reports a change that the server refused, and one made offline, which does not wait", async () => {
    const { failures, server, adminApi, queryClient } = setUp(() => failure("UNAUTHENTICATED"));
    const lock = (): Promise<Todo> => new MutationObserver(queryClient, adminApi.lock.mutationOptions()).mutate({ params });

    await expect(lock()).rejects.toMatchObject({ code: "UNAUTHENTICATED" } satisfies Partial<RequestError>);
    onlineManager.setOnline(false);
    await expect(lock()).rejects.toMatchObject({ reason: "offline" } satisfies Partial<RequestError>);

    expect(server.log).toHaveLength(1);
    expect(failures).toMatchObject([{ mutationKey: ["admin", "lock"] }, { mutationKey: ["admin", "lock"] }]);
  });
});

describe("the live stream", () => {
  it("makes the admin data out of date too when events may have been missed", async () => {
    vi.useFakeTimers();
    const streams: FakeStream[] = [];
    const client = setUp(() => {
      const stream = new FakeStream();
      streams.push(stream);
      return stream.response;
    });
    fill(client);
    const subscription = client.api.todos.changes.subscriptionOptions().signals.subscribe();
    await vi.advanceTimersByTimeAsync(0);
    expect(outdated(client)).toEqual([]);

    streams.at(0)?.close();
    await vi.advanceTimersByTimeAsync(1000);

    expect(streams).toHaveLength(2);
    expect(outdated(client)).toEqual([
      ["todos", "list"],
      ["admin", "overview"],
    ]);
    subscription.unsubscribe();
  });
});
