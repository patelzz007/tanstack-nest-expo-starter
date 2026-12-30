// @vitest-environment jsdom
import { contract, type Todo } from "@repo/contracts";
import { focusManager, MutationObserver, onlineManager, useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { act, cleanup, render, screen } from "@testing-library/react";
import { type ReactNode, StrictMode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

import type { ChangeFailure } from "../../src/api-client.js";
import { useApi } from "../../src/api-provider.js";
import { createOfflineClient, type OfflineClient } from "../../src/offline/offline-client.js";
import { OfflineProvider, useOnline, useWaitingChanges } from "../../src/offline/offline-provider.js";
import { clientConfig, FakeApi, failure, type Handler, hold, success } from "../fake-api.js";
import { countingIds, page, todo, uuid } from "../fixtures.js";
import { FakeState, FakeStorage } from "./fake-device.js";

const { todos } = contract;
const DAY_MS = 24 * 60 * 60 * 1000;
const SETTLE_MS = 500;
const SETTLE_STEPS = 10;

/** What stays when the app is closed: the phone and the server. */
class World {
  public readonly storage = new FakeStorage();
  public readonly connectivity = new FakeState();
  public readonly appState = new FakeState();
  public readonly failures: ChangeFailure[] = [];
  public readonly storageErrors: Error[] = [];
  public readonly server: FakeApi;
  private readonly createId = countingIds();
  private close: (() => void) | undefined;

  public constructor(handler: Handler) {
    this.server = new FakeApi(handler);
  }

  /** Starts the app: a new client on the same phone. */
  public async open(cacheVersion = "1", children: ReactNode = null): Promise<OfflineClient> {
    const client = createOfflineClient({
      ...clientConfig(this.server),
      createId: this.createId,
      onChangeFailed: (failed): void => void this.failures.push(failed),
      onStorageFailed: (error): void => void this.storageErrors.push(error),
      storage: this.storage,
      connectivity: this.connectivity,
      appState: this.appState,
      cacheVersion,
    });
    client.registerOptimisticUpdate(client.api.todos.update, (cache, { input }) =>
      cache.edit(client.api.todos.byId, (found) => (found.id === input.params.id ? { ...found, ...input.body } : found)),
    );
    client.registerOptimisticUpdate(client.api.todos.create, (cache, { input: { body }, madeAt }) => {
      const created: Todo = { ...todo(0), ...body, createdAt: madeAt, updatedAt: madeAt };
      cache.seed(client.api.todos.byId.queryKey({ params: { id: created.id } }), created);
    });
    const { unmount } = render(<OfflineProvider client={client}>{children}</OfflineProvider>);
    this.close = unmount;
    await settle();
    return client;
  }

  /** Closes the app the way Android does: without warning. */
  public kill(): void {
    this.close?.();
  }

  /** Switches the connection. */
  public async setOnline(isOnline: boolean): Promise<void> {
    this.server.reachable = isOnline;
    act(() => this.connectivity.set(isOnline));
    await settle();
  }
}

/** Lets everything that is due happen, including writes to storage. In steps, because React renders only after each. */
async function settle(ms = SETTLE_MS): Promise<void> {
  for (let step = 0; step < SETTLE_STEPS; step += 1) await act(() => vi.advanceTimersByTimeAsync(ms / SETTLE_STEPS));
}

/** Starts an update of a todo, whose outcome the test sees in the cache and the reports. */
function update({ queryClient, api }: OfflineClient, index: number, body: { title?: string; done?: boolean }): void {
  const observer = new MutationObserver(queryClient, api.todos.update.mutationOptions());
  observer.mutate({ params: { id: uuid(index) }, body }).catch(() => undefined);
}

/** Starts the creation of a todo. */
function create({ queryClient, api }: OfflineClient, index: number, title: string): void {
  const observer = new MutationObserver(queryClient, api.todos.create.mutationOptions());
  observer.mutate({ body: { id: uuid(index), title } }).catch(() => undefined);
}

/** A todo as screens see it. */
function seen({ queryClient, api }: OfflineClient, index: number): Todo | undefined {
  return queryClient.getQueryData(api.todos.byId.queryKey({ params: { id: uuid(index) } }));
}

/** Puts a todo into the cache as if it had been fetched. */
function cacheTodo({ queryClient, api }: OfflineClient, index: number, updatedAt = Date.now()): void {
  queryClient.setQueryData(api.todos.byId.queryKey({ params: { id: uuid(index) } }), todo(index), { updatedAt });
}

const accept: Handler = ({ method }) => (method === "GET" ? failure("NOT_FOUND") : success(todos.update, todo(1)));

beforeEach(() => void vi.useFakeTimers());
afterEach(() => {
  cleanup();
  onlineManager.setOnline(true);
  focusManager.setFocused(undefined);
  vi.useRealTimers();
});

describe("changes made offline", () => {
  it("are shown, wait, survive a restart and are sent one at a time in order", async () => {
    const world = new World(accept);
    const first = await world.open();
    cacheTodo(first, 1);
    await world.setOnline(false);
    update(first, 1, { title: "A" });
    update(first, 1, { done: true });
    update(first, 1, { title: "C" });
    await settle();
    expect(seen(first, 1)).toMatchObject({ title: "C", done: true });
    world.kill();

    const second = await world.open();
    expect(seen(second, 1)).toMatchObject({ title: "C", done: true });
    expect(world.server.requests).toEqual([]);

    const answers = [hold<Response>(), hold<Response>(), hold<Response>()];
    const waiting = answers.values();
    world.server.handler = () => waiting.next().value?.promise ?? failure("NOT_FOUND");
    await world.setOnline(true);
    for (const [index, answer] of answers.entries()) {
      expect(world.server.calls).toHaveLength(index + 1);
      answer.resolve(success(todos.update, todo(1)));
      await settle();
    }

    expect(world.server.calls.slice(0, 3).map(({ body }) => body)).toEqual([{ title: "A" }, { done: true }, { title: "C" }]);
    expect(world.server.requests.map(({ path }) => path)).not.toContain("/batch");
    expect(world.failures).toEqual([]);
    expect(second.queryClient.isMutating()).toBe(0);
  });

  it("keep the key they were made with over a restart and over attempts", async () => {
    const world = new World(accept);
    const first = await world.open();
    await world.setOnline(false);
    update(first, 1, { done: true });
    create(first, 5, "Milk");
    await settle();
    world.kill();
    await world.open();
    expect(world.storage.text).toContain(uuid(100));

    // The connection is reported as back, but the first requests are lost.
    act(() => world.connectivity.set(true));
    await settle();
    await settle(3000);
    expect(world.server.calls).toEqual([]);
    world.server.reachable = true;
    world.server.handler = ({ method }) => (method === "POST" ? success(todos.create, todo(5)) : success(todos.update, todo(1)));
    await settle(30_000);

    const keys = world.server.requests.map(({ key }) => key);
    expect(keys.length).toBeGreaterThan(3);
    expect(new Set(keys.slice(0, -1))).toEqual(new Set([uuid(100)]));
    expect(keys.at(-1)).toBe(uuid(101));
    expect(world.failures).toEqual([]);
  });

  it("may build on a record that was created offline", async () => {
    const world = new World(accept);
    const first = await world.open();
    await world.setOnline(false);
    create(first, 5, "Milk");
    update(first, 5, { title: "Oat milk" });
    await settle();
    expect(seen(first, 5)).toMatchObject({ title: "Oat milk" });
    world.kill();
    const second = await world.open();
    expect(seen(second, 5)).toMatchObject({ title: "Oat milk" });

    world.server.handler = ({ method }) => (method === "POST" ? success(todos.create, todo(5)) : success(todos.update, todo(5)));
    await world.setOnline(true);

    expect(world.server.log).toEqual(["POST /todos", `PATCH /todos/${uuid(5)}`]);
    expect(seen(second, 5)).toMatchObject({ title: "Oat milk" });
  });

  it("are taken back and reported when the server refuses them, while later ones still go", async () => {
    const world = new World(accept);
    const first = await world.open();
    cacheTodo(first, 1);
    cacheTodo(first, 2);
    await world.setOnline(false);
    update(first, 1, { title: "Refused" });
    update(first, 1, { done: true });
    update(first, 2, { title: "Fine" });
    await settle();
    world.kill();
    const second = await world.open();

    world.server.handler = ({ body }) =>
      JSON.stringify(body).includes("Refused") ? failure("FORBIDDEN", "Not yours") : success(todos.update, todo(1));
    await world.setOnline(true);

    expect(world.server.calls).toHaveLength(3);
    expect(seen(second, 1)).toEqual(todo(1, { done: true }));
    expect(seen(second, 2)).toMatchObject({ title: "Fine" });
    expect(world.failures).toMatchObject([{ error: { message: "Not yours" }, mutationKey: ["todos", "update"] }]);
  });

  it.each([
    { name: "a 502 page of a proxy", refuse: () => new Response("<html>", { status: 502 }) },
    { name: "a 503", refuse: () => failure("SERVICE_UNAVAILABLE") },
    { name: "a 429", refuse: () => failure("RATE_LIMITED") },
    { name: "a 504 page of a proxy", refuse: () => new Response("<html>", { status: 504 }) },
    { name: "a 429 page of a proxy", refuse: () => new Response("<html>", { status: 429 }) },
    { name: "the sign-in page of a network", refuse: () => new Response("<html>Sign in") },
  ])("wait and keep their order and keys after $name", async ({ refuse }) => {
    const world = new World(accept);
    const client = await world.open();
    await world.setOnline(false);
    update(client, 1, { title: "A" });
    update(client, 1, { title: "B" });
    await settle();
    world.server.handler = refuse;
    await world.setOnline(true);
    await settle(3000);
    expect(new Set(world.server.calls.map(({ key }) => key))).toEqual(new Set([uuid(100)]));
    expect(client.queryClient.isMutating()).toBe(2);

    world.server.handler = accept;
    await settle(30_000);

    expect(world.server.calls.slice(-2).map(({ body, key }) => [body, key])).toEqual([
      [{ title: "A" }, uuid(100)],
      [{ title: "B" }, uuid(101)],
    ]);
    expect(world.failures).toEqual([]);
  });

  it.each([
    { name: "a 500", refuse: () => failure("INTERNAL_ERROR") },
    { name: "a page that says the address is wrong", refuse: () => new Response("<html>", { status: 404 }) },
    {
      name: "an answer of our API that this version cannot read",
      refuse: () => Response.json({ success: true, data: { id: 1 }, meta: {} }),
    },
  ])("give up after $name, so that the later ones can go", async ({ refuse }) => {
    const world = new World(accept);
    const client = await world.open();
    await world.setOnline(false);
    update(client, 1, { title: "A" });
    update(client, 1, { title: "B" });
    await settle();
    world.server.handler = refuse;
    await world.setOnline(true);

    expect(world.server.calls).toHaveLength(2);
    expect(world.failures).toHaveLength(2);
  });

  it("say with a key that a removal is the same one, when the first answer was lost", async () => {
    const world = new World(accept);
    const client = await world.open();
    let isLost = false;
    world.server.handler = ({ method }) => {
      if (method === "DELETE" && !isLost) {
        isLost = true;
        throw new TypeError("Network request failed");
      }
      return success(todos.remove, { id: uuid(1) });
    };
    void new MutationObserver(client.queryClient, client.api.todos.remove.mutationOptions()).mutate({ params: { id: uuid(1) } });
    await settle(3000);

    expect(world.server.calls).toMatchObject([
      { method: "DELETE", key: uuid(100) },
      { method: "DELETE", key: uuid(100) },
    ]);
    expect(world.failures).toEqual([]);
  });

  it("are sent again when the app was killed before the answer came", async () => {
    const world = new World(() => new Promise<Response>(() => undefined));
    const first = await world.open();
    update(first, 1, { done: true });
    await settle();
    expect(world.server.calls).toHaveLength(1);
    world.kill();

    world.server.handler = accept;
    await world.open();

    expect(world.server.calls.map(({ key }) => key)).toEqual([uuid(100), uuid(100)]);
  });

  it("remember what their call asked for", async () => {
    const world = new World(() => failure("CONFLICT"));
    const first = await world.open();
    cacheTodo(first, 1);
    await world.setOnline(false);
    const options = first.api.todos.update.mutationOptions({ optimistic: false, toast: false });
    void new MutationObserver(first.queryClient, options).mutate({ params: { id: uuid(1) }, body: { done: true } });
    await settle();
    world.kill();
    const second = await world.open();
    expect(seen(second, 1)?.done).toBe(false);

    await world.setOnline(true);

    expect(world.server.calls).toHaveLength(1);
    expect(world.failures).toEqual([]);
  });

  it("wait for the retries the call allows after an error of the server", async () => {
    const world = new World(() => failure("INTERNAL_ERROR"));
    const client = await world.open();
    const options = client.api.todos.update.mutationOptions({ retry: 1, retryDelay: 10 });
    const change = new MutationObserver(client.queryClient, options).mutate({ params: { id: uuid(1) }, body: { done: true } });
    const outcome = expect(change).rejects.toMatchObject({ code: "INTERNAL_ERROR" });
    await settle();
    await outcome;
    expect(world.server.calls).toHaveLength(2);
  });

  it("are not sent twice when React starts the client twice", async () => {
    const world = new World(accept);
    const first = await world.open();
    await world.setOnline(false);
    update(first, 1, { done: true });
    await settle();
    world.kill();

    const second = createOfflineClient({
      ...clientConfig(world.server),
      createId: countingIds(),
      onStorageFailed: () => undefined,
      storage: world.storage,
      connectivity: world.connectivity,
      appState: world.appState,
      cacheVersion: "1",
    });
    render(<OfflineProvider client={second}>{null}</OfflineProvider>, { wrapper: StrictMode });
    await settle();
    await world.setOnline(true);

    expect(world.server.calls).toHaveLength(1);
  });
});

describe("the stored cache", () => {
  /** Shows the first todo and the list, or why there is nothing. */
  function Screen(): ReactNode {
    const api = useApi();
    const one = useQuery(api.todos.byId.queryOptions({ params: { id: uuid(1) } }));
    const list = useInfiniteQuery(api.todos.list.infiniteQueryOptions());
    return (
      <p>
        {one.data?.title ?? one.fetchStatus} {list.data?.pages.length ?? list.fetchStatus}
      </p>
    );
  }

  it("is shown after a restart without a connection, and fetched again with one", async () => {
    const world = new World(({ path }) =>
      path.startsWith("/todos?") ? success(todos.list, page([todo(1)])) : success(todos.byId, todo(1)),
    );
    await world.open("1", <Screen />);
    expect(screen.getByText("Todo 1 1")).toBeDefined();
    const { length } = world.server.calls;
    await world.setOnline(false);
    world.kill();

    await world.open("1", <Screen />);
    expect(screen.getByText("Todo 1 1")).toBeDefined();
    expect(world.server.calls).toHaveLength(length);

    world.server.handler = ({ path }) =>
      path.startsWith("/todos?") ? success(todos.list, page([todo(1)])) : success(todos.byId, todo(1, { title: "New" }));
    await world.setOnline(true);
    expect(screen.getByText("New 1")).toBeDefined();
  });

  it("holds what the server said, without the waiting changes", async () => {
    const world = new World(accept);
    const client = await world.open();
    cacheTodo(client, 1);
    await world.setOnline(false);
    update(client, 1, { title: "Waiting" });
    create(client, 5, "Milk");
    await settle();

    expect(JSON.parse(world.storage.text)).toMatchObject({
      clientState: { queries: [{ state: { data: { title: "Todo 1" } } }], mutations: [{}, {}] },
    });
  });

  it("keeps a result whose refresh failed", async () => {
    const world = new World(() => failure("INTERNAL_ERROR"));
    const first = await world.open();
    cacheTodo(first, 1);
    const options = first.api.todos.byId.queryOptions({ params: { id: uuid(1) } }, { staleTime: 0 });
    void first.queryClient.prefetchQuery(options);
    await settle();
    expect(first.queryClient.getQueryState(options.queryKey)?.status).toBe("error");
    world.kill();

    expect(seen(await world.open(), 1)).toEqual(todo(1));
  });

  it("drops results after 14 days, and keeps waiting changes however old they are", async () => {
    const world = new World(accept);
    const first = await world.open();
    cacheTodo(first, 1);
    cacheTodo(first, 2, Date.now() + 2 * DAY_MS);
    await world.setOnline(false);
    update(first, 1, { done: true });
    await settle();
    world.kill();
    vi.setSystemTime(Date.now() + 15 * DAY_MS);

    const second = await world.open();

    expect(seen(second, 1)).toBeUndefined();
    expect(seen(second, 2)).toEqual(todo(2));
    await world.setOnline(true);
    expect(world.server.calls).toMatchObject([{ method: "PATCH", body: { done: true } }]);
  });

  it("drops results of another version, and keeps waiting changes", async () => {
    const world = new World(accept);
    const first = await world.open("1");
    cacheTodo(first, 1);
    await world.setOnline(false);
    update(first, 1, { done: true });
    await settle();
    world.kill();

    const second = await world.open("2");

    expect(seen(second, 1)).toBeUndefined();
    await world.setOnline(true);
    expect(world.server.calls).toHaveLength(1);
  });

  it("holds the 50 newest results", async () => {
    const world = new World(accept);
    const first = await world.open();
    for (let index = 0; index < 60; index += 1) cacheTodo(first, index, Date.now() + index);
    await settle();
    world.kill();

    const second = await world.open();

    expect(second.queryClient.getQueryCache().getAll()).toHaveLength(50);
    expect(seen(second, 9)).toBeUndefined();
    expect(seen(second, 10)).toEqual(todo(10));
  });

  it("starts empty when it cannot be read, and says so", async () => {
    const world = new World(accept);
    world.storage.values.set("repo-query-cache", "{");
    const client = await world.open();

    expect(world.storageErrors).toHaveLength(1);
    cacheTodo(client, 1);
    await settle();
    expect(world.storage.text).toContain("Todo 1");
  });

  it("gives up results for changes when the storage is full, oldest first", async () => {
    const world = new World(accept);
    const client = await world.open();
    world.storage.capacity = 3000;
    for (let index = 0; index < 20; index += 1) cacheTodo(client, index, Date.now() + index);
    await world.setOnline(false);
    update(client, 1, { done: true });
    await settle(5000);

    expect(world.storage.text).toContain(uuid(100));
    expect(world.storage.text).toContain("Todo 19");
    expect(world.storage.text).not.toContain('"Todo 1"');
    expect(world.storageErrors).toEqual([]);
  });

  it("says so when not even the changes fit", async () => {
    const world = new World(accept);
    const client = await world.open();
    world.storage.capacity = 10;
    cacheTodo(client, 1);
    await settle(5000);

    expect(world.storageErrors.at(0)).toEqual(new Error("Full"));
  });
});

describe("signing out", () => {
  it("forgets the cache and the waiting changes, in memory and in storage", async () => {
    const world = new World(accept);
    const client = await world.open();
    cacheTodo(client, 1);
    await world.setOnline(false);
    update(client, 1, { done: true });
    await settle();

    await act(() => client.clear());
    await settle();

    expect(world.storage.text).not.toContain("Todo 1");
    expect(world.storage.text).not.toContain(uuid(100));
    await world.setOnline(true);
    await settle(60_000);
    expect(world.server.calls).toEqual([]);
    world.kill();
    expect(seen(await world.open(), 1)).toBeUndefined();
  });
});

describe("hooks", () => {
  /** Shows what a banner would. */
  function Banner(): ReactNode {
    return (
      <p>
        {useOnline() ? "online" : "offline"}, {useWaitingChanges()} waiting
      </p>
    );
  }

  it("tell whether the device is online and how many changes wait", async () => {
    const world = new World(accept);
    const client = await world.open("1", <Banner />);
    expect(screen.getByText("online, 0 waiting")).toBeDefined();

    await world.setOnline(false);
    act(() => {
      update(client, 1, { done: true });
      update(client, 2, { done: true });
    });
    await settle();
    expect(screen.getByText("offline, 2 waiting")).toBeDefined();

    await world.setOnline(true);
    expect(screen.getByText("online, 0 waiting")).toBeDefined();
  });

  it("stop listening to the phone when the app closes", async () => {
    const world = new World(accept);
    await world.open();
    expect([world.connectivity.isWatched, world.appState.isWatched]).toEqual([true, true]);
    act(() => world.appState.set(false));
    expect(focusManager.isFocused()).toBe(false);

    world.kill();
    expect([world.connectivity.isWatched, world.appState.isWatched]).toEqual([false, false]);
  });

  it("do not start saving when the app closes before the cache was read", async () => {
    const world = new World(accept);
    const client = createOfflineClient({
      ...clientConfig(world.server),
      createId: countingIds(),
      onStorageFailed: () => undefined,
      storage: world.storage,
      connectivity: world.connectivity,
      appState: world.appState,
      cacheVersion: "1",
    });
    const onRestored = vi.fn<() => void>();

    client.start(onRestored)();
    await settle();
    cacheTodo(client, 1);
    await settle();

    expect(onRestored).not.toHaveBeenCalled();
    expect(world.storage.text).toBe("");
  });
});
