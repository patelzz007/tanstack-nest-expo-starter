// @vitest-environment jsdom
import { onlineManager } from "@tanstack/react-query";
import { act, cleanup, renderHook, type RenderHookResult, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

import { clientConfig, FakeApi, failure, hold } from "../../../test/fake-api.js";
import { FakeTodoApi } from "../../../test/fake-todo-api.js";
import { todo } from "../../../test/fixtures.js";
import { createApiClient } from "../../api-client.js";
import { api } from "../../api-hooks.js";
import { ApiProvider } from "../../api-provider.js";
import { type ApiClient } from "../../client-parts.js";
import { collectFailures } from "../../commands/collect-failures.js";
import { cancelled, RequestError } from "../../request-error.js";
import { useTask } from "../../use-task.js";
import { useCached } from "../use-cached.js";
import { useRefresh } from "../use-refresh.js";

const ALL = [todo(1), todo(2), todo(3)];

/** A client on three todos, and the provider to render hooks in. */
function setUp(): { server: FakeTodoApi; client: ApiClient; wrapper: (props: { children: ReactNode }) => ReactNode } {
  const server = new FakeTodoApi(ALL);
  const client = createApiClient(clientConfig(server));
  return { server, client, wrapper: ({ children }) => <ApiProvider client={client}>{children}</ApiProvider> };
}

afterEach(cleanup);

describe("cachedOutputs", () => {
  it("finds single results and every page of every list, whatever the input", async () => {
    const { client } = setUp();
    const { list, byId } = client.api.todos;
    expect(client.cachedOutputs(list)).toEqual([]);

    await client.queryClient.fetchQuery(list.queryOptions({ query: { page: 1, limit: 1 } }));
    await client.queryClient.fetchInfiniteQuery({ ...list.infiniteQueryOptions(), pages: 2 });
    void client.queryClient.prefetchQuery(list.queryOptions({ query: { page: 2, limit: 1 } }));

    const ids = client.cachedOutputs(list).map(({ data }) => data.map(({ title }) => title));
    expect(ids).toEqual([["Todo 3"], ["Todo 3", "Todo 2"], ["Todo 1"]]);
    expect(client.cachedOutputs(byId)).toEqual([]);
  });
});

describe("useCached", () => {
  it("follows the cache and fetches nothing", async () => {
    const { server, client, wrapper } = setUp();
    const { byId } = client.api.todos;
    const { result } = renderHook(() => useCached(({ cachedOutputs }) => cachedOutputs(byId).at(0)?.title), { wrapper });
    expect(result.current).toBeUndefined();
    expect(server.calls).toEqual([]);

    await act(() => client.queryClient.fetchQuery(byId.queryOptions({ params: { id: todo(1).id } })));
    await waitFor(() => expect(result.current).toBe("Todo 1"));

    act(() => client.writeServerData((cache) => cache.edit(byId, (found) => ({ ...found, title: "New" }))));
    await waitFor(() => expect(result.current).toBe("New"));
    expect(server.calls).toHaveLength(1);
  });
});

describe("useRefresh", () => {
  interface Screen extends RenderHookResult<{ refresh: () => void; change: () => Promise<void> }, undefined> {
    readonly server: FakeTodoApi;
    /** How often the list was asked for. */
    readonly countReads: () => number;
  }

  /** Opens a screen with the list on it, which was fetched once. */
  async function open(): Promise<Screen> {
    const { server, client, wrapper } = setUp();
    const hook = renderHook(
      () => {
        api.todos.list.useQuery();
        const { mutateAsync } = api.todos.update.useMutation();
        return {
          refresh: useRefresh([client.api.todos.list]),
          change: async (): Promise<void> => void (await mutateAsync({ params: { id: todo(1).id }, body: { done: true } })),
        };
      },
      { wrapper },
    );
    await act(() => vi.advanceTimersByTimeAsync(10));
    const countReads = (): number => server.log.filter((line) => line.startsWith("GET /todos?")).length;
    expect(countReads()).toBe(1);
    return { ...hook, server, countReads };
  }

  /** Lets time pass. */
  async function pass(ms: number): Promise<void> {
    await act(() => vi.advanceTimersByTimeAsync(ms));
  }

  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  it("fetches what is on screen once for all calls of a short time", async () => {
    const { result, countReads } = await open();

    result.current.refresh();
    await pass(200);
    result.current.refresh();
    await pass(40);
    expect(countReads()).toBe(1);

    await pass(20);
    expect(countReads()).toBe(2);
    await pass(1000);
    expect(countReads()).toBe(2);
  });

  it("leaves it to a change of our own that is under way", async () => {
    const { server, result, countReads } = await open();
    const { handler } = server;
    const gate = hold<undefined>();
    server.handler = async (call) => {
      await gate.promise;
      return handler(call);
    };
    const change = result.current.change();
    await pass(10);

    result.current.refresh();
    await pass(1000);
    expect(countReads()).toBe(1);

    gate.resolve(undefined);
    await act(() => change);
    await pass(1000);
    expect(countReads()).toBe(2);
  });

  it("leaves it to a change of our own that was made during the pause", async () => {
    const { result, countReads } = await open();
    result.current.refresh();
    await pass(50);

    await act(async () => {
      const change = result.current.change();
      await vi.advanceTimersByTimeAsync(20);
      await change;
    });
    await pass(1000);

    expect(countReads()).toBe(2);
  });

  it("fetches nothing once the screen is closed", async () => {
    const { result, unmount, countReads } = await open();
    result.current.refresh();

    unmount();
    await pass(1000);

    expect(countReads()).toBe(1);
  });
});

describe("useTask", () => {
  /** Renders a task that notes how it ended, on a client that notes what it reports. */
  function start(run: () => Promise<number>, onSuccess: (result: number) => void = () => undefined) {
    const reports: string[] = [];
    const errors: Error[] = [];
    const client = createApiClient({
      ...clientConfig(new FakeApi(() => failure("CONFLICT"))),
      onChangeFailed: ({ error }) => void reports.push(error.message),
    });
    const hook = renderHook(() => useTask({ run, onSuccess, onError: (error) => void errors.push(error) }), {
      wrapper: ({ children }) => <ApiProvider client={client}>{children}</ApiProvider>,
    });
    return { ...hook, client, reports, errors };
  }

  it("says that it is under way, and hands over the result", async () => {
    const gate = hold<number>();
    const results: number[] = [];
    const { result } = start(
      () => gate.promise,
      (count) => void results.push(count),
    );
    expect(result.current.isPending).toBe(false);

    act(() => result.current.start());
    await waitFor(() => expect(result.current.isPending).toBe(true));
    await act(async () => gate.resolve(3));

    await waitFor(() => expect(result.current.isPending).toBe(false));
    expect(results).toEqual([3]);
  });

  it("hands over the error of a call and leaves the client's report out", async () => {
    const { result, reports, errors } = start(async () => {
      throw cancelled();
    });

    act(() => result.current.start());

    await waitFor(() => expect(errors).toEqual([expect.any(RequestError)]));
    expect(reports).toEqual([]);
  });

  it("hands over what went wrong with the result", async () => {
    const { result, errors } = start(
      async () => 1,
      () => {
        throw new Error("No space");
      },
    );

    act(() => result.current.start());

    await waitFor(() => expect(errors).toEqual([new Error("No space")]));
  });

  it("does not wait for a connection", async () => {
    onlineManager.setOnline(false);
    const { result, errors } = start(async () => {
      throw cancelled();
    });

    act(() => result.current.start());

    await waitFor(() => expect(errors).toHaveLength(1));
    onlineManager.setOnline(true);
  });
});

describe("collectFailures", () => {
  it("waits for all, and returns the errors in the order they happened", async () => {
    const [slow, quick] = [hold<number>(), hold<number>()];
    const collected = collectFailures([slow.promise, Promise.resolve(1), quick.promise]);

    quick.reject(cancelled());
    await quick.promise.catch(() => undefined);
    slow.reject(new Error("A mistake of our own"));

    expect((await collected).map(({ reason }) => reason)).toEqual(["cancelled", "unreadable"]);
  });

  it("returns nothing when all went well", async () => {
    expect(await collectFailures([Promise.resolve(1)])).toEqual([]);
  });
});
