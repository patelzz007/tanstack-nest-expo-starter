import { contract, defineUpload, type ErrorCode, item, type Todo } from "@repo/contracts";
import { InfiniteQueryObserver, MutationObserver, onlineManager, QueryClient, QueryObserver } from "@tanstack/react-query";
import { of } from "rxjs";
import { afterEach, describe, expect, expectTypeOf, it, vi } from "vite-plus/test";
import { z } from "zod";

import { clientConfig, FakeApi, failure, type Handler, type Held, hold, success } from "../../../test/fake-api.js";
import { countingIds, page, todo, uuid } from "../../../test/fixtures.js";
import { createApiClient } from "../../api-client.js";
import { type ApiClient } from "../../client-parts.js";
import { type ChangeFailure } from "../../ports.js";
import { type UploadFile } from "../../ports.js";
import { Connection } from "../../transport/connection.js";
import { uploadCalls } from "../command-calls.js";

const { todos } = contract;
const ID = uuid(1);
const params = { id: ID };

/** Shows a change of a todo in its detail and in every list, and a new todo at the top. */
function registerUpdates({ api, registerOptimisticUpdate }: ApiClient): void {
  registerOptimisticUpdate(api.todos.update, (cache, { input, madeAt }) => {
    const change = (found: Todo): Todo => (found.id === input.params.id ? { ...found, ...input.body, updatedAt: madeAt } : found);
    cache.edit(api.todos.byId, change);
    cache.edit(api.todos.list, (output) =>
      output.data.some(({ id }) => id === input.params.id) ? { ...output, data: output.data.map(change) } : output,
    );
  });
  registerOptimisticUpdate(api.todos.create, (cache, { input: { body }, madeAt }) => {
    const created = { ...todo(1), ...body, createdAt: madeAt, updatedAt: madeAt };
    cache.edit(api.todos.list, (output, place) => (place.page === 0 ? { ...output, data: [created, ...output.data] } : output));
    cache.seed(api.todos.byId.queryKey({ params: { id: created.id } }), created);
  });
}

/** The options of an update that these tests use. */
interface UpdateOptions {
  readonly optimistic?: boolean;
  readonly toast?: boolean;
  readonly retry?: number;
  readonly retryDelay?: number;
  readonly onError?: (error: Error) => void;
}

/** A client on a fake API, with what the tests look at. */
interface Setup {
  readonly server: FakeApi;
  readonly failures: ChangeFailure[];
  readonly client: ApiClient;
  readonly api: ApiClient["api"];
  readonly queryClient: QueryClient;
  /** The todo as screens see it. */
  readonly seen: () => Todo | undefined;
  /** Starts an update and returns its promise. Alone, because the calls of a batch are answered together. */
  readonly update: (body: { title?: string; done?: boolean }, options?: UpdateOptions) => Promise<Todo>;
}

/** A client on a fake API that knows how updates look, with the reports of failures. */
function setUp(handler: Handler = () => failure("NOT_FOUND")): Setup {
  const server = new FakeApi(handler);
  const failures: ChangeFailure[] = [];
  const client = createApiClient({
    ...clientConfig(server),
    createId: countingIds(),
    onChangeFailed: (failed) => failures.push(failed),
  });
  registerUpdates(client);
  const { api, queryClient } = client;

  return {
    server,
    failures,
    client,
    api,
    queryClient,
    seen: () => queryClient.getQueryData(api.todos.byId.queryKey({ params })),
    update: (body, options) =>
      new MutationObserver(queryClient, api.todos.update.mutationOptions({ batch: false, ...options })).mutate({ params, body }),
  };
}

/** An API whose answers to PATCH requests are given by the test, in the order they arrive. */
function heldUpdates(server: FakeApi): [Held<Response>, Held<Response>, Held<Response>] {
  const answers: [Held<Response>, Held<Response>, Held<Response>] = [hold(), hold(), hold()];
  const waiting = answers.values();
  server.handler = ({ method }) =>
    method === "PATCH" ? (waiting.next().value?.promise ?? failure("CONFLICT")) : failure("NOT_FOUND");
  return answers;
}

afterEach(() => {
  onlineManager.setOnline(true);
  vi.useRealTimers();
});

describe("after a change", () => {
  it.each([
    { name: "succeeded", response: () => success(todos.update, todo(1, { done: true })) },
    { name: "failed", response: () => failure("CONFLICT") },
  ])("fetches the resource again when it $name", async ({ response }) => {
    const { server, api, queryClient, update } = setUp(({ method }) =>
      method === "GET" ? success(todos.byId, todo(1)) : response(),
    );
    const observer = new QueryObserver(queryClient, api.todos.byId.queryOptions({ params }));
    const stop = observer.subscribe(() => undefined);
    await expect.poll(() => observer.getCurrentResult().isSuccess).toBe(true);

    await update({ done: true }).catch(() => undefined);

    await expect.poll(() => server.log.filter((line) => line.startsWith("GET")).length).toBe(2);
    stop();
  });

  it("fetches once after several changes, when the last has settled", async () => {
    const { server, api, queryClient, update } = setUp();
    queryClient.setQueryData(api.todos.byId.queryKey({ params }), todo(1));
    const observer = new QueryObserver(queryClient, api.todos.byId.queryOptions({ params }));
    const stop = observer.subscribe(() => undefined);
    const [first, second] = heldUpdates(server);
    const changes = [update({ done: true }), update({ title: "New" })];
    await expect.poll(() => server.calls.length).toBe(2);

    first.resolve(success(todos.update, todo(1, { done: true })));
    await changes.at(0);
    expect(server.log).not.toContain(`GET /todos/${ID}`);
    expect(queryClient.getQueryState(api.todos.byId.queryKey({ params }))?.isInvalidated).toBe(true);

    second.resolve(success(todos.update, todo(1, { done: true, title: "New" })));
    await changes.at(1);
    await expect.poll(() => server.log).toContain(`GET /todos/${ID}`);
    stop();
  });

  it("fetches once when several changes settle at the same moment", async () => {
    const { server, api, queryClient, update } = setUp();
    queryClient.setQueryData(api.todos.byId.queryKey({ params }), todo(1));
    const observer = new QueryObserver(queryClient, api.todos.byId.queryOptions({ params }));
    const stop = observer.subscribe(() => undefined);
    const [first, second] = heldUpdates(server);
    const changes = [update({ done: true }), update({ title: "New" })];
    await expect.poll(() => server.calls.length).toBe(2);

    first.resolve(success(todos.update, todo(1, { done: true })));
    second.resolve(success(todos.update, todo(1, { done: true, title: "New" })));
    await Promise.all(changes);

    await expect.poll(() => server.log.filter((line) => line === `GET /todos/${ID}`)).toHaveLength(1);
    stop();
  });

  it("leaves a mutation of the app's own alone", async () => {
    const { queryClient, api, failures } = setUp();
    const key = api.todos.byId.queryKey({ params });
    queryClient.setQueryData(key, todo(1));

    await expect(
      new MutationObserver(queryClient, { mutationFn: () => Promise.reject(new Error("Own")) }).mutate(),
    ).rejects.toThrow("Own");

    expect(queryClient.getQueryState(key)?.isInvalidated).toBe(false);
    expect(failures).toMatchObject([{ error: { reason: "unreadable" }, mutationKey: undefined }]);
  });
});

describe("optimistic updates", () => {
  it("shows a change before the server has answered, and keeps it when it agrees", async () => {
    const { server, api, queryClient, seen, update } = setUp();
    queryClient.setQueryData(api.todos.byId.queryKey({ params }), todo(1));
    const [answer] = heldUpdates(server);

    const change = update({ done: true });
    await expect.poll(() => seen()?.done).toBe(true);
    answer.resolve(success(todos.update, todo(1, { done: true })));
    await change;

    expect(seen()?.done).toBe(true);
  });

  it("takes a refused change back and reports it", async () => {
    const { server, api, queryClient, seen, update, failures } = setUp();
    queryClient.setQueryData(api.todos.byId.queryKey({ params }), todo(1));
    const [answer] = heldUpdates(server);
    const change = update({ done: true });
    await expect.poll(() => seen()?.done).toBe(true);

    answer.resolve(failure("FORBIDDEN", "Not yours"));

    await expect(change).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(seen()).toEqual(todo(1));
    expect(failures).toMatchObject([{ error: { message: "Not yours" }, mutationKey: ["todos", "update"] }]);
  });

  it("takes back only the refused one of several changes to one record", async () => {
    const { server, api, queryClient, seen, update } = setUp();
    queryClient.setQueryData(api.todos.byId.queryKey({ params }), todo(1));
    const [first, second, third] = heldUpdates(server);
    const changes = [update({ title: "A" }), update({ done: true }), update({ title: "C" })];
    await expect.poll(() => seen()).toMatchObject({ title: "C", done: true });
    await expect.poll(() => server.calls.length).toBe(3);

    // A snapshot of the state before the first change would now also undo the other two.
    first.resolve(failure("CONFLICT"));
    await expect(changes.at(0)).rejects.toMatchObject({ code: "CONFLICT" });
    expect(seen()).toMatchObject({ title: "C", done: true });

    // And one of the state before the third would bring the first back.
    third.resolve(failure("CONFLICT"));
    await expect(changes.at(2)).rejects.toMatchObject({ code: "CONFLICT" });
    expect(seen()).toMatchObject({ title: "Todo 1", done: true });

    second.resolve(success(todos.update, todo(1, { done: true })));
    await changes.at(1);
    expect(seen()).toMatchObject({ title: "Todo 1", done: true });
  });

  it("keeps a pending change on top of data that arrives meanwhile, and of what the server announces", async () => {
    const { server, client, api, queryClient, seen, update } = setUp();
    queryClient.setQueryData(api.todos.byId.queryKey({ params }), todo(1));
    const [answer] = heldUpdates(server);
    const change = update({ done: true });
    await expect.poll(() => server.calls.length).toBe(1);

    const held = server.handler;
    server.handler = () => success(todos.byId, todo(1, { title: "Fetched" }));
    await queryClient.fetchQuery(api.todos.byId.queryOptions({ params }, { staleTime: 0 }));
    expect(seen()).toMatchObject({ title: "Fetched", done: true });

    client.writeServerData((cache) => cache.edit(api.todos.byId, (found) => ({ ...found, title: "Announced" })));
    expect(seen()).toMatchObject({ title: "Announced", done: true });

    server.handler = held;
    answer.resolve(failure("CONFLICT"));
    await expect(change).rejects.toMatchObject({ code: "CONFLICT" });
    expect(seen()).toEqual(todo(1, { title: "Announced" }));
  });

  it("keeps a pending change when a refresh is cancelled because its screen closed", async () => {
    const { server, api, queryClient, seen, update } = setUp();
    queryClient.setQueryData(api.todos.byId.queryKey({ params }), todo(1));
    server.handler = () => new Promise<Response>(() => undefined);
    const observer = new QueryObserver(queryClient, api.todos.byId.queryOptions({ params }, { staleTime: 0 }));
    const stop = observer.subscribe(() => undefined);
    await expect.poll(() => server.calls.length).toBe(1);

    void update({ done: true });
    await expect.poll(() => seen()?.done).toBe(true);
    stop();

    expect(seen()?.done).toBe(true);
  });

  it("changes each page of a list, and leaves results alone that have nothing to change", async () => {
    const { server, api, queryClient, update } = setUp();
    const key = api.todos.list.infiniteQueryKey();
    const single = api.todos.list.queryKey({ query: { limit: 1 } });
    const other = { pages: [page([todo(3)])], pageParams: [null] };
    queryClient.setQueryData(key, { pages: [page([todo(2)], "next"), page([todo(1)])], pageParams: [null, "next"] });
    queryClient.setQueryData(api.todos.list.infiniteQueryKey({ query: { limit: 3 } }), other);
    queryClient.setQueryData(single, page([todo(1)]));
    heldUpdates(server);

    void update({ done: true });

    await expect.poll(() => queryClient.getQueryData(single)?.data).toMatchObject([{ done: true }]);
    expect(queryClient.getQueryData(key)?.pages).toMatchObject([{ data: [{ done: false }] }, { data: [{ done: true }] }]);
    expect(queryClient.getQueryData(api.todos.list.infiniteQueryKey({ query: { limit: 3 } }))).toBe(other);
  });

  it("makes the detail of a new record available, and forgets it when the server refuses", async () => {
    const { server, api, queryClient } = setUp();
    const answer = hold<Response>();
    server.handler = () => answer.promise;
    const key = api.todos.byId.queryKey({ params: { id: uuid(5) } });
    const existing = api.todos.byId.queryKey({ params: { id: uuid(6) } });
    queryClient.setQueryData(existing, todo(6));
    const create = (index: number) =>
      new MutationObserver(queryClient, api.todos.create.mutationOptions({ batch: false })).mutate({
        body: { id: uuid(index), title: "Milk" },
      });

    const change = create(5);
    void create(6).catch(() => undefined);
    await expect.poll(() => queryClient.getQueryData(key)).toMatchObject({ title: "Milk", done: false });
    expect(queryClient.getQueryData(existing)).toEqual(todo(6));

    answer.resolve(failure("CONFLICT"));
    await expect(change).rejects.toMatchObject({ code: "CONFLICT" });
    expect(queryClient.getQueryState(key)).toMatchObject({ status: "pending", dataUpdatedAt: 0 });
    expect(queryClient.getQueryData(key)).toBeUndefined();
  });

  it("copes with a result that has left the cache", async () => {
    const { server, api, queryClient, seen, update } = setUp();
    queryClient.setQueryData(api.todos.byId.queryKey({ params }), todo(1));
    const [answer] = heldUpdates(server);
    const change = update({ done: true });
    await expect.poll(() => seen()?.done).toBe(true);
    queryClient.removeQueries({ queryKey: api.todos.pathKey() });

    answer.resolve(failure("CONFLICT"));

    await expect(change).rejects.toMatchObject({ code: "CONFLICT" });
    expect(seen()).toBeUndefined();
  });

  it("waits for the server when the call asks for that", async () => {
    const { server, api, queryClient, seen, update } = setUp();
    queryClient.setQueryData(api.todos.byId.queryKey({ params }), todo(1));
    heldUpdates(server);

    void update({ done: true }, { optimistic: false });

    await expect.poll(() => server.calls.length).toBe(1);
    expect(seen()?.done).toBe(false);
  });

  it("does not show input that will be refused", async () => {
    const { server, api, queryClient, seen, update } = setUp();
    queryClient.setQueryData(api.todos.byId.queryKey({ params }), todo(1));

    await expect(update({ title: " " })).rejects.toMatchObject({ reason: "invalid" });

    expect(seen()).toEqual(todo(1));
    expect(server.calls).toEqual([]);
  });
});

describe("an answer that was on its way", () => {
  const list = page([todo(1), todo(2)]);
  const key = ({ api }: Setup): ReturnType<ApiClient["api"]["todos"]["list"]["queryKey"]> => api.todos.list.queryKey();
  /** The todos on the page as screens see them. */
  const shown = (setup: Setup): Todo[] | undefined => setup.queryClient.getQueryData(key(setup))?.data;
  /** Counts how often the list was asked for. */
  const reads = ({ server }: Setup): number => server.log.filter((line) => line.startsWith("GET /todos?")).length;

  /** A screen with the list, whose answers to reads and changes are given by the test, in order. */
  function openList(cached?: typeof list): {
    setup: Setup;
    answers: Held<Response>[];
    changes: Held<Response>[];
    stop: () => void;
  } {
    const answers: Held<Response>[] = [];
    const changes: Held<Response>[] = [];
    const setup = setUp(({ method }) => {
      const answer = hold<Response>();
      (method === "GET" ? answers : changes).push(answer);
      return answer.promise;
    });
    if (cached !== undefined) setup.queryClient.setQueryData(key(setup), cached);
    const observer = new QueryObserver(setup.queryClient, setup.api.todos.list.queryOptions({}, { staleTime: 0, batch: false }));
    return { setup, answers, changes, stop: observer.subscribe(() => undefined) };
  }

  it("does not undo what the server announced meanwhile", async () => {
    const { setup, answers, stop } = openList(list);
    await expect.poll(() => answers.length).toBe(1);

    setup.client.writeServerData((cache) =>
      cache.edit(setup.api.todos.list, (output) => ({ ...output, data: [todo(1, { title: "Announced" }), todo(2)] })),
    );
    answers.at(0)?.resolve(success(todos.list, list));

    await expect.poll(() => setup.queryClient.isFetching()).toBe(0);
    expect(shown(setup)).toEqual([todo(1, { title: "Announced" }), todo(2)]);
    expect(reads(setup)).toBe(1);
    stop();
  });

  it("does not undo a confirmed change while another is under way", async () => {
    const { setup, answers, changes, stop } = openList(list);
    await expect.poll(() => answers.length).toBe(1);
    const first = setup.update({ done: true });
    const second = setup.update({ title: "New" });
    await expect.poll(() => changes.length).toBe(2);

    changes.at(0)?.resolve(success(todos.update, todo(1, { done: true })));
    await first;
    answers.at(0)?.resolve(success(todos.list, list));
    await expect.poll(() => setup.queryClient.isFetching()).toBe(0);
    expect(shown(setup)?.at(0)).toMatchObject({ title: "New", done: true });

    changes.at(1)?.resolve(failure("CONFLICT"));
    await expect(second).rejects.toMatchObject({ code: "CONFLICT" });
    expect(shown(setup)?.at(0)).toMatchObject({ title: "Todo 1", done: true });
    stop();
  });

  it("is kept with a change that was confirmed during the first load, and asked for again", async () => {
    const { setup, answers, changes, stop } = openList();
    await expect.poll(() => answers.length).toBe(1);
    const options = setup.api.todos.create.mutationOptions({ batch: false });
    const create = new MutationObserver(setup.queryClient, options).mutate({ body: { id: uuid(9), title: "Milk" } });
    await expect.poll(() => changes.length).toBe(1);
    changes.at(0)?.resolve(success(todos.create, todo(9, { title: "Milk" })));
    await create;

    answers.at(0)?.resolve(success(todos.list, list));

    await expect.poll(() => shown(setup)?.map(({ title }) => title)).toEqual(["Milk", "Todo 1", "Todo 2"]);
    await expect.poll(() => answers.length).toBe(2);
    answers.at(1)?.resolve(success(todos.list, page([todo(9)])));
    await expect.poll(() => shown(setup)).toEqual([todo(9)]);
    expect(reads(setup)).toBe(2);
    stop();
  });

  it("is out of date after a change that nobody could show, also when no screen shows it", async () => {
    const { setup, answers, changes, stop } = openList(list);
    await expect.poll(() => answers.length).toBe(1);
    stop();
    const prefetch = setup.queryClient.prefetchQuery(setup.api.todos.list.queryOptions({}, { staleTime: 0, batch: false }));
    await expect.poll(() => answers.length).toBe(2);
    const change = setup.update({ done: true }, { optimistic: false });
    await expect.poll(() => changes.length).toBe(1);
    changes.at(0)?.resolve(success(todos.update, todo(1, { done: true })));
    await change;

    answers.at(1)?.resolve(success(todos.list, list));
    await prefetch;

    expect(setup.queryClient.getQueryState(key(setup))?.isInvalidated).toBe(true);
    expect(reads(setup)).toBe(2);
  });

  it("is taken as it is when it was asked for after the announcement", async () => {
    const { setup, answers, stop } = openList(list);
    await expect.poll(() => answers.length).toBe(1);
    setup.client.writeServerData((cache) =>
      cache.edit(setup.api.todos.list, (output) => ({ ...output, data: [todo(1, { title: "Announced" })] })),
    );
    answers.at(0)?.resolve(failure("INTERNAL_ERROR"));
    await expect.poll(() => setup.queryClient.isFetching()).toBe(0);

    void setup.queryClient.refetchQueries({ queryKey: key(setup) });
    await expect.poll(() => answers.length).toBe(2);
    answers.at(1)?.resolve(success(todos.list, page([todo(1, { title: "Later" })])));

    await expect.poll(() => shown(setup)).toEqual([todo(1, { title: "Later" })]);
    stop();
  });

  it("changes only the result it is for", async () => {
    const { setup, answers, stop } = openList(list);
    await expect.poll(() => answers.length).toBe(1);
    const created = todo(5);
    const detail = setup.api.todos.byId.queryKey({ params: { id: created.id } });
    setup.client.writeServerData((cache) => {
      cache.edit(setup.api.todos.list, (output) => ({ ...output, data: [created] }));
      cache.edit(setup.api.todos.byId, () => created);
      cache.seed(detail, created);
    });
    const newer = todo(5, { title: "Newer" });
    setup.queryClient.setQueryData(detail, newer);
    setup.queryClient.setQueryData(setup.api.todos.byId.queryKey({ params }), todo(1));

    answers.at(0)?.resolve(success(todos.list, list));

    await expect.poll(() => setup.queryClient.isFetching()).toBe(0);
    expect(shown(setup)).toEqual([created]);
    expect(setup.queryClient.getQueryData(detail)).toEqual(newer);
    expect(setup.seen()).toEqual(todo(1));
    stop();
  });

  it("does not make a pending change the server's when it is the next page", async () => {
    const answer = hold<Response>();
    const { client, api, queryClient, server, update } = setUp(({ method, path }) => {
      if (method === "PATCH") return answer.promise;
      return success(todos.list, path.includes("cursor=") ? page([todo(2)]) : page([todo(1)], "next"));
    });
    const observer = new InfiniteQueryObserver(queryClient, api.todos.list.infiniteQueryOptions());
    const stop = observer.subscribe(() => undefined);
    await expect.poll(() => observer.getCurrentResult().isSuccess).toBe(true);
    const change = update({ done: true });
    await expect.poll(() => server.log).toContain(`PATCH /todos/${ID}`);

    const next = observer.fetchNextPage();
    client.writeServerData((cache) =>
      cache.edit(api.todos.list, (output) => ({
        ...output,
        data: output.data.map((found) => ({ ...found, title: "Announced" })),
      })),
    );
    await next;
    const pages = (): Todo[][] | undefined =>
      queryClient.getQueryData(api.todos.list.infiniteQueryKey())?.pages.map(({ data }) => data);
    expect(pages()).toMatchObject([[{ title: "Announced", done: true }], [{ title: "Announced", done: false }]]);

    server.handler = () => new Promise<Response>(() => undefined);
    answer.resolve(failure("CONFLICT"));
    await expect(change).rejects.toMatchObject({ code: "CONFLICT" });
    expect(pages()).toMatchObject([[{ title: "Announced", done: false }], [{ title: "Announced", done: false }]]);
    stop();
  });

  it("is not kept as the next page of a list that only a pending change made", async () => {
    const answer = hold<Response>();
    const { client, api, queryClient, update } = setUp(({ method }) =>
      method === "PATCH" ? answer.promise : success(todos.list, page([todo(2)])),
    );
    const listKey = api.todos.list.infiniteQueryKey();
    const made = { pages: [page([todo(1)], "next")], pageParams: [null] };
    client.registerOptimisticUpdate(api.todos.update, (cache) => cache.seed(listKey, made));
    const change = update({ done: true });
    await expect.poll(() => queryClient.getQueryData(listKey)).toEqual(made);
    const observer = new InfiniteQueryObserver(queryClient, api.todos.list.infiniteQueryOptions({}, { staleTime: Infinity }));
    const stop = observer.subscribe(() => undefined);

    await observer.fetchNextPage();
    expect(queryClient.getQueryData(listKey)).toEqual(made);
    stop();

    answer.resolve(failure("CONFLICT"));
    await expect(change).rejects.toMatchObject({ code: "CONFLICT" });
    expect(queryClient.getQueryData(listKey)).toBeUndefined();
  });
});

describe("sending a change", () => {
  it("uses one key for all attempts, and another for the next change", async () => {
    const { server, update } = setUp();
    let attempts = 0;
    server.handler = () => (++attempts < 3 ? failure("INTERNAL_ERROR") : success(todos.update, todo(1)));

    await update({ done: true }, { retry: 2, retryDelay: 1 });
    await update({ done: false });

    expect(server.calls.map(({ key }) => key)).toEqual([uuid(100), uuid(100), uuid(100), uuid(101)]);
  });

  it("tells two changes with the same input object apart", async () => {
    const { server, api, queryClient } = setUp(() => success(todos.update, todo(1)));
    const input = { params, body: { done: true } };
    const send = () => new MutationObserver(queryClient, api.todos.update.mutationOptions({ batch: false })).mutate(input);

    await Promise.all([send(), send()]);

    expect(new Set(server.calls.map(({ key }) => key)).size).toBe(2);
    expect(server.requests.map(({ path }) => path)).not.toContain("/batch");
  });

  it("sends no key where repeating is harmless", async () => {
    const { server, api, queryClient } = setUp(() => success(todos.replace, todo(1)));
    const input = { params, body: { title: "Milk", done: true } };

    await new MutationObserver(queryClient, api.todos.replace.mutationOptions()).mutate(input);

    expect(server.calls).toMatchObject([{ method: "PUT", key: undefined, body: input.body }]);
  });

  it.each([
    { name: "never without being asked", code: "INTERNAL_ERROR", options: {}, calls: 1 },
    { name: "never after a 4xx", code: "CONFLICT", options: { retry: 3 }, calls: 1 },
  ] satisfies { name: string; code: ErrorCode; options: { retry?: number }; calls: number }[])(
    "tries again $name",
    async ({ code, options, calls }) => {
      const { server, update } = setUp(() => failure(code));
      await expect(update({ done: true }, { ...options, retryDelay: 1 })).rejects.toMatchObject({ code });
      expect(server.calls).toHaveLength(calls);
    },
  );

  it("does not report a failure when the call handles it", async () => {
    const { failures, update } = setUp(() => failure("CONFLICT"));
    const onError = vi.fn<(error: Error) => void>();

    await expect(update({ done: true }, { toast: false, onError: (error) => onError(error) })).rejects.toMatchObject({
      code: "CONFLICT",
    });

    expect(failures).toEqual([]);
    expect(onError).toHaveBeenCalledOnce();
  });

  it("fails at once in a browser that is offline", async () => {
    const { server, update, failures } = setUp();
    onlineManager.setOnline(false);

    await expect(update({ done: true }, { retry: 3 })).rejects.toMatchObject({ reason: "offline", message: "You are offline" });

    expect(server.requests).toEqual([]);
    expect(failures).toHaveLength(1);
  });
});

describe("signing out", () => {
  it("cancels what is under way, forgets everything and reports nothing", async () => {
    const { server, client, api, queryClient, seen, update, failures } = setUp();
    queryClient.setQueryData(api.todos.byId.queryKey({ params }), todo(1));
    heldUpdates(server);
    const change = update({ done: true });
    await expect.poll(() => server.calls.length).toBe(1);

    await client.clear();

    await expect(change).rejects.toMatchObject({ reason: "cancelled" });
    expect(server.requests.at(0)?.signal.aborted).toBe(true);
    expect(seen()).toBeUndefined();
    expect(queryClient.getMutationCache().getAll()).toEqual([]);
    expect(failures).toEqual([]);
  });

  it("does not send a change again that was waiting for its next attempt", async () => {
    vi.useFakeTimers();
    const { server, client, update } = setUp(() => failure("INTERNAL_ERROR"));
    const change = update({ done: true }, { retry: 5 });
    const outcome = expect(change).rejects.toMatchObject({ reason: "cancelled" });
    await vi.advanceTimersByTimeAsync(10);
    expect(server.calls).toHaveLength(1);

    await client.clear();
    await vi.advanceTimersByTimeAsync(60_000);

    await outcome;
    expect(server.calls).toHaveLength(1);
  });
});

describe("uploads", () => {
  const avatar = defineUpload({
    path: "/people/:id/avatar",
    input: { params: z.object({ id: z.uuid() }) },
    file: { mimeTypes: ["image/png"], maxBytes: 10 },
    output: item(z.object({ url: z.string() })),
  });
  const input = { params: { id: ID } };

  /** The calls of an upload endpoint, which the contract does not have yet. */
  class UploadSetup {
    public readonly server: FakeApi;
    public readonly queryClient = new QueryClient();
    public readonly calls = uploadCalls(
      {
        connection: new Connection({
          ...clientConfig(new FakeApi(() => failure("NOT_FOUND"))),
          fetch: (url, init) => this.server.fetch(url, init),
          headers: () => ({}),
          timeoutMs: 1000,
        }),
        queryClient: this.queryClient,
        createId: countingIds(),
        queuesChanges: true,
        streamsAllowed: of(true),
        outdatedKeys: (key) => [key],
      },
      ["people", "avatar"],
      avatar,
    );

    public constructor(handler: Handler = () => success(avatar, { url: "/a.png" })) {
      this.server = new FakeApi(handler);
    }
  }

  const file = new File(["12345"], "me.png", { type: "image/png" });

  it("sends the file as a form with a key, on its own", async () => {
    const forms: FormData[] = [];
    const { server, calls } = new UploadSetup();
    const { append } = FormData.prototype;
    const spy = vi.spyOn(FormData.prototype, "append").mockImplementation(function record(this: FormData, name, value) {
      forms.push(this);
      return append.call(this, name, value);
    });

    expect(await calls.call({ ...input, file })).toEqual({ url: "/a.png" });
    spy.mockRestore();

    expect(server.requests).toMatchObject([{ method: "POST", path: `/people/${ID}/avatar`, key: uuid(100) }]);
    // `fetch` writes the content type, because only it knows the boundary.
    expect(server.requests.at(0)?.headers).not.toHaveProperty("content-type");
    expect(forms.at(0)?.get("file")).toMatchObject({ name: "me.png", size: 5 });
  });

  it("works with useMutation, keeps its key over attempts and never waits offline", async () => {
    let attempts = 0;
    const { server, queryClient, calls } = new UploadSetup(() =>
      ++attempts === 1 ? failure("INTERNAL_ERROR") : success(avatar, { url: "/a.png" }),
    );
    const send = () =>
      new MutationObserver(queryClient, calls.mutationOptions({ retry: 1, retryDelay: 1 })).mutate({ ...input, file });

    expect(await send()).toEqual({ url: "/a.png" });
    expect(server.calls.map(({ key }) => key)).toEqual([uuid(100), uuid(100)]);

    onlineManager.setOnline(false);
    await expect(send()).rejects.toMatchObject({ reason: "offline" });
    expect(calls.mutationKey()).toEqual(["people", "avatar"]);
  });

  it("refuses a file that breaks the rules before sending it", async () => {
    const { server, calls } = new UploadSetup();
    const wrong = new File(["12345678901"], "me.gif", { type: "image/gif" });

    await expect(calls.call({ ...input, file: wrong })).rejects.toMatchObject({
      reason: "invalid",
      fieldErrors: { "file.type": ["File type must be one of: image/png"], "file.size": ["File must be at most 10 bytes"] },
    });
    expect(server.requests).toEqual([]);
  });

  it("can be cancelled by the caller, and passes the server's refusal on", async () => {
    const { server, calls } = new UploadSetup(() => new Promise<Response>(() => undefined));
    const leaving = new AbortController();
    const upload = calls.call({ ...input, file }, { signal: leaving.signal });
    leaving.abort();
    await expect(upload).rejects.toMatchObject({ reason: "cancelled" });

    server.handler = () => failure("UNSUPPORTED_MEDIA_TYPE");
    await expect(calls.call({ ...input, file })).rejects.toMatchObject({ code: "UNSUPPORTED_MEDIA_TYPE" });
  });

  it("requires the file and the input", () => {
    const { calls } = new UploadSetup();

    expectTypeOf<File>().toExtend<UploadFile>();
    expectTypeOf(calls.call).parameter(0).toExtend<{ params: { id: string }; file: UploadFile }>();
    expectTypeOf<[{ params: { id: string }; file: UploadFile }]>().toExtend<Parameters<UploadSetup["calls"]["call"]>>();
    expectTypeOf<[{ params: { id: string } }]>().not.toExtend<Parameters<UploadSetup["calls"]["call"]>>();
  });
});
