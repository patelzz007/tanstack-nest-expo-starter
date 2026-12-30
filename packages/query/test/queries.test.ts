import { contract, type ErrorCode, type Page, type SortOrder, type Todo, type TodoSort } from "@repo/contracts";
import {
  type InfiniteData,
  InfiniteQueryObserver,
  QueryObserver,
  useInfiniteQuery,
  useMutation,
  useQuery,
} from "@tanstack/react-query";
import { describe, expect, expectTypeOf, it, vi } from "vite-plus/test";

import { type ApiClient, createApiClient } from "../src/api-client.js";
import type { Api } from "../src/api.js";
import type { ChangeContext } from "../src/changes.js";
import type { RequestError } from "../src/request-error.js";
import { clientConfig, FakeApi, failure, type Handler, success } from "./fake-api.js";
import { page, todo, uuid } from "./fixtures.js";

const { todos, health } = contract;
const ID = uuid(1);

/** A client on a fake API. */
function setUp(handler: Handler): ApiClient & { server: FakeApi } {
  const server = new FakeApi(handler);
  return { server, ...createApiClient(clientConfig(server)) };
}

describe("keys", () => {
  const { api } = setUp(() => failure("NOT_FOUND"));

  it("starts every key with the resource and the action", () => {
    expect(api.todos.pathKey()).toEqual(["todos"]);
    expect(api.health.pathKey()).toEqual(["health"]);
    expect(api.todos.list.pathKey()).toEqual(["todos", "list"]);
    expect(api.todos.byId.queryKey({ params: { id: ID } })).toEqual(["todos", "byId", "query", { params: { id: ID } }]);
    expect(api.todos.list.infiniteQueryKey({ query: { limit: 5 } })).toEqual([
      "todos",
      "list",
      "infinite",
      { query: { limit: 5 } },
    ]);
    expect(api.todos.update.mutationKey()).toEqual(["todos", "update"]);
  });

  it("gives a call without input the key of a call with empty input", () => {
    expect(api.todos.list.queryKey()).toEqual(api.todos.list.queryKey({}));
    expect(api.todos.list.queryOptions().queryKey).toEqual(api.todos.list.queryKey());
  });

  it("names every endpoint as the contract does", () => {
    const names = Object.entries(contract).flatMap(([resource, actions]) =>
      Object.keys(actions).map((action) => [resource, action]),
    );

    expect(names).toEqual([
      api.health.check.pathKey(),
      api.todos.list.pathKey(),
      api.todos.byId.pathKey(),
      api.todos.search.pathKey(),
      api.todos.create.mutationKey(),
      api.todos.replace.mutationKey(),
      api.todos.update.mutationKey(),
      api.todos.remove.mutationKey(),
      api.todos.changes.subscriptionOptions().subscriptionKey.slice(0, 2),
    ]);
  });
});

describe("queryOptions", () => {
  it("fetches once, keeps the data fresh for 30 s, and shares it by input", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const { server, api, queryClient } = setUp(() => success(todos.byId, todo(1)));
    const options = api.todos.byId.queryOptions({ params: { id: ID } });

    expect(await queryClient.fetchQuery(options)).toEqual(todo(1));
    vi.advanceTimersByTime(29_000);
    await queryClient.fetchQuery(options);
    expect(server.calls).toHaveLength(1);

    vi.advanceTimersByTime(2000);
    await queryClient.fetchQuery(options);
    expect(server.calls).toHaveLength(2);
    expect(queryClient.getQueryData(options.queryKey)).toEqual(todo(1));
    vi.useRealTimers();
  });

  it("passes TanStack Query's own options on", async () => {
    const { api, queryClient } = setUp(() => success(todos.byId, todo(1)));
    const observer = new QueryObserver(
      queryClient,
      api.todos.byId.queryOptions({ params: { id: ID } }, { select: ({ title }) => title.length, enabled: true }),
    );

    const stop = observer.subscribe(() => undefined);
    await expect.poll(() => observer.getCurrentResult().data).toBe(6);
    stop();
  });

  it("sends the queries of one screen together, unless one opts out", async () => {
    const { server, api, queryClient } = setUp(({ path }) =>
      path === "/health" ? success(health.check, { status: "ok", uptime: 1, timestamp: 1 }) : success(todos.byId, todo(1)),
    );

    await Promise.all([
      queryClient.fetchQuery(api.health.check.queryOptions({}, { batch: false })),
      queryClient.fetchQuery(api.todos.byId.queryOptions({ params: { id: uuid(1) } })),
      queryClient.fetchQuery(api.todos.byId.queryOptions({ params: { id: uuid(2) } })),
    ]);

    expect(server.requests.map(({ path }) => path)).toEqual(["/health", "/batch"]);
  });

  it("ends the request when the last screen that wants it closes", async () => {
    const { server, api, queryClient } = setUp(() => new Promise<Response>(() => undefined));
    const observer = new QueryObserver(queryClient, api.health.check.queryOptions());
    const stop = observer.subscribe(() => undefined);
    await expect.poll(() => server.requests.length).toBe(1);

    stop();

    expect(server.requests.at(0)?.signal.aborted).toBe(true);
  });
});

describe("retries of a query", () => {
  it.each([
    { name: "never without being asked", code: "INTERNAL_ERROR", retry: undefined, calls: 1 },
    { name: "as often as the caller allows", code: "INTERNAL_ERROR", retry: 2, calls: 3 },
    { name: "never after a 4xx", code: "NOT_FOUND", retry: 2, calls: 1 },
  ] satisfies { name: string; code: ErrorCode; retry: number | undefined; calls: number }[])(
    "$name",
    async ({ code, retry, calls }) => {
      const { server, api, queryClient } = setUp(() => failure(code));
      const options = api.health.check.queryOptions({}, { retryDelay: 1, ...(retry === undefined ? {} : { retry }) });

      await expect(queryClient.fetchQuery(options)).rejects.toMatchObject({ code });
      expect(server.calls).toHaveLength(calls);
    },
  );
});

describe("infiniteQueryOptions", () => {
  it("asks for each page with the cursor of the one before it", async () => {
    const { server, api, queryClient } = setUp(({ path }) =>
      success(todos.list, path.includes("cursor=second") ? page([todo(2)]) : page([todo(1)], "second")),
    );
    const observer = new InfiniteQueryObserver(queryClient, api.todos.list.infiniteQueryOptions({ query: { limit: 5 } }));
    const stop = observer.subscribe(() => undefined);
    await expect.poll(() => observer.getCurrentResult().hasNextPage).toBe(true);

    await observer.fetchNextPage();

    expect(server.log).toEqual(["GET /todos?limit=5", "GET /todos?limit=5&cursor=second"]);
    expect(observer.getCurrentResult()).toMatchObject({ hasNextPage: false, data: { pageParams: [null, "second"] } });
    stop();
  });

  it("passes the search in the body and the cursor in the query string", async () => {
    const { server, api, queryClient } = setUp(() => success(todos.search, page([todo(1)])));

    const list = await queryClient.fetchInfiniteQuery(
      api.todos.search.infiniteQueryOptions({ body: { text: "milk" } }, { staleTime: 0, retry: 1, batch: false }),
    );

    expect(list.pages).toEqual([page([todo(1)])]);
    expect(server.calls).toMatchObject([{ method: "QUERY", path: "/todos/search?limit=20", body: { text: "milk" } }]);
    expect(queryClient.getQueryData(api.todos.search.infiniteQueryKey({ body: { text: "milk" } }))).toEqual(list);
  });
});

describe("types", () => {
  type Todos = Api["todos"];

  it("infers inputs and outputs from the contract", () => {
    expectTypeOf<Todos["byId"]["call"]>().returns.toEqualTypeOf<Promise<Todo>>();
    expectTypeOf<Todos["list"]["call"]>().returns.toEqualTypeOf<Promise<Page<Todo>>>();
    expectTypeOf<Todos["byId"]["call"]>().parameter(0).toEqualTypeOf<{ params: { id: string } }>();
    expectTypeOf<Parameters<Todos["search"]["queryKey"]>>().toEqualTypeOf<
      [
        input: {
          query?: { cursor?: string; limit?: number; page?: number; sort?: TodoSort; order?: SortOrder };
          body: { text?: string; done?: boolean };
        },
      ]
    >();
    // An input may be left out only when the endpoint can do without it.
    expectTypeOf<[]>().toExtend<Parameters<Todos["list"]["queryOptions"]>>();
    expectTypeOf<[]>().toExtend<Parameters<Api["health"]["check"]["queryOptions"]>>();
    expectTypeOf<[]>().not.toExtend<Parameters<Todos["byId"]["queryOptions"]>>();
    expectTypeOf<[]>().not.toExtend<Parameters<Todos["search"]["infiniteQueryOptions"]>>();
  });

  it("refuses wrong calls", () => {
    type ById = Parameters<Todos["byId"]["queryOptions"]>;

    expectTypeOf<[{ params: { id: number } }]>().not.toExtend<ById>();
    expectTypeOf<[{ params: Record<string, string> }]>().not.toExtend<ById>();
    expectTypeOf<[{ params: { id: string } }, { retry: boolean }]>().not.toExtend<ById>();
    expectTypeOf<Todos["create"]["call"]>().parameter(0).not.toExtend<{ body: { title: number } }>();
    // Reading endpoints cannot be used to change something, single results have no pages, and streams are not fetched.
    expectTypeOf<Todos["byId"]>().not.toHaveProperty("mutationOptions");
    expectTypeOf<Todos["byId"]>().not.toHaveProperty("infiniteQueryOptions");
    expectTypeOf<Todos["create"]>().not.toHaveProperty("queryOptions");
    expectTypeOf<Todos["changes"]>().not.toHaveProperty("call");
    expectTypeOf<Todos>().not.toHaveProperty("rename");
  });

  it("carries the types into the hooks", () => {
    /** Never called: only its types matter. */
    const useEverything = (api: Api): void => {
      const one = useQuery(api.todos.byId.queryOptions({ params: { id: ID } }));
      const title = useQuery(api.todos.byId.queryOptions({ params: { id: ID } }, { select: (found) => found.title }));
      const list = useInfiniteQuery(api.todos.list.infiniteQueryOptions());
      const count = useInfiniteQuery(api.todos.list.infiniteQueryOptions({}, { select: ({ pages }) => pages.length }));
      const update = useMutation(api.todos.update.mutationOptions());

      expectTypeOf(one.data).toEqualTypeOf<Todo | undefined>();
      expectTypeOf(one.error).toEqualTypeOf<RequestError | null>();
      expectTypeOf(title.data).toEqualTypeOf<string | undefined>();
      expectTypeOf(list.data).toEqualTypeOf<InfiniteData<Page<Todo>, string | null> | undefined>();
      expectTypeOf(count.data).toEqualTypeOf<number | undefined>();
      expectTypeOf(update.data).toEqualTypeOf<Todo | undefined>();
      expectTypeOf(update.context).toEqualTypeOf<ChangeContext | undefined>();
      expectTypeOf(update.mutate).parameter(0).toEqualTypeOf<{
        params: { id: string };
        body: { title?: string | undefined; done?: boolean | undefined };
      }>();
    };
    expectTypeOf(useEverything).returns.toEqualTypeOf<void>();
  });
});
