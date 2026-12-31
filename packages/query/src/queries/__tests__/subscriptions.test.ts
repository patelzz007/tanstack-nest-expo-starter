import type { TodoChange } from "@repo/contracts";
import { focusManager, onlineManager, type QueryClient } from "@tanstack/react-query";
import type { Subscription } from "rxjs";
import { afterEach, beforeEach, describe, expect, it, type MockInstance, vi } from "vite-plus/test";

import { clientConfig, FakeApi, failure } from "../../../test/fake-api.js";
import { FakeStream } from "../../../test/fake-stream.js";
import { todo, uuid } from "../../../test/fixtures.js";
import { online, onlineAndFocused } from "../../activity.js";
import { withStandardAdapters } from "../../adapters/standard.js";
import { type ApiClient, createClientParts } from "../../client-parts.js";
import type { RequestError } from "../../request-error.js";
import { STREAM_SILENCE_MS } from "../../transport/event-stream.js";

const LONGEST_FIRST_RETRY_MS = 1000;
const created: TodoChange = { type: "todo.created.v1", todo: todo(1) };

let subscription: Subscription | undefined;

/** A client on a stream that the test drives, and everything it noticed. */
interface Setup {
  readonly server: FakeApi;
  readonly client: ApiClient;
  /** The connections, oldest first. */
  readonly streams: FakeStream[];
  readonly invalidate: MockInstance<QueryClient["invalidateQueries"]>;
  readonly signals: string[];
  readonly events: TodoChange[];
  readonly errors: RequestError[];
  /** Starts listening. */
  readonly listen: () => void;
}

/** Subscribes to the changes of a client whose API hands out the given responses, one for each connection. */
function setUp(streamsAllowed = online, headers = (): Record<string, string> => ({})): Setup {
  const streams: FakeStream[] = [];
  const server = new FakeApi(() => {
    const stream = new FakeStream();
    streams.push(stream);
    return stream.response;
  });
  const { client } = createClientParts(withStandardAdapters({ ...clientConfig(server), headers }), {
    queuesChanges: false,
    streamsAllowed,
  });
  const invalidate = vi.spyOn(client.queryClient, "invalidateQueries");
  const signals: string[] = [];
  const events: TodoChange[] = [];
  const errors: RequestError[] = [];

  const listen = (): void => {
    subscription = client.api.todos.changes.subscriptionOptions().signals.subscribe({
      next: (signal) => {
        signals.push(signal.type);
        if (signal.type === "event") events.push(signal.event);
      },
      error: (error: RequestError) => errors.push(error),
    });
  };

  return { server, client, streams, invalidate, signals, events, errors, listen };
}

/** Lets everything that is due happen. */
async function settle(ms = 0): Promise<void> {
  await vi.advanceTimersByTimeAsync(ms);
}

beforeEach(() => void vi.useFakeTimers());
afterEach(() => {
  subscription?.unsubscribe();
  onlineManager.setOnline(true);
  focusManager.setFocused(undefined);
  vi.useRealTimers();
});

describe("a stream", () => {
  it("asks for events and passes them on, also when they arrive in pieces", async () => {
    const { server, streams, signals, events, listen } = setUp();
    listen();
    await settle();
    const text = `data: ${JSON.stringify(created)}\n\n`;

    streams.at(0)?.write(text.slice(0, 20));
    await settle();
    expect(events).toEqual([]);
    streams.at(0)?.write(text.slice(20));
    streams.at(0)?.send({ type: "todo.removed.v1", id: uuid(1) });
    await settle();

    expect(events).toEqual([created, { type: "todo.removed.v1", id: uuid(1) }]);
    expect(signals).toEqual(["connecting", "open", "event", "event"]);
    expect(server.requests).toMatchObject([{ path: "/todos/changes", headers: { accept: "text/event-stream" } }]);
  });

  it("does not split a letter that takes several bytes", async () => {
    const { streams, events, listen } = setUp();
    listen();
    await settle();
    const bytes = new TextEncoder().encode(`data: ${JSON.stringify({ ...created, todo: todo(1, { title: "Café" }) })}\n\n`);
    const cut = bytes.indexOf(0xc3) + 1;
    // The two halves of the letter are in different chunks.
    streams.at(0)?.writeBytes(bytes.slice(0, cut));
    streams.at(0)?.writeBytes(bytes.slice(cut));
    await settle();

    expect(events).toMatchObject([{ todo: { title: "Café" } }]);
  });

  it("fetches the resource again when an event cannot be read", async () => {
    const { streams, invalidate, signals, listen } = setUp();
    listen();
    await settle();

    streams.at(0)?.write('data: {"type":"todo.archived.v9"}\n\n');
    await settle();

    expect(signals.at(-1)).toBe("missed");
    expect(invalidate).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ queryKey: ["todos"] }));
  });

  it("stays connected while pings arrive, and does not report them", async () => {
    const { server, streams, signals, listen } = setUp();
    listen();
    await settle();

    for (let count = 0; count < 5; count += 1) {
      await settle(STREAM_SILENCE_MS - 1);
      streams.at(0)?.ping();
      await settle();
    }

    expect(server.requests).toHaveLength(1);
    expect(signals).toEqual(["connecting", "open"]);
  });
});

describe("a lost stream", () => {
  it.each([
    { name: "the server closes it", lose: (stream?: FakeStream) => stream?.close(), wait: 0 },
    { name: "the connection breaks", lose: (stream?: FakeStream) => stream?.break(), wait: 0 },
    { name: "it goes silent", lose: () => undefined, wait: STREAM_SILENCE_MS },
    {
      name: "one event never ends",
      lose: (stream?: FakeStream) => ["data: ", "x".repeat(1_100_000), "x"].forEach((text) => stream?.write(text)),
      wait: 0,
    },
  ])("is opened again when $name, and the data is fetched again", async ({ lose, wait }) => {
    const { server, streams, invalidate, signals, events, listen } = setUp();
    listen();
    await settle();
    expect(invalidate).not.toHaveBeenCalled();

    lose(streams.at(0));
    await settle(wait);
    expect(server.requests.at(0)?.signal.aborted).toBe(true);
    await settle(LONGEST_FIRST_RETRY_MS);

    expect(signals).toEqual(["connecting", "open", "connecting", "open"]);
    expect(invalidate).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ queryKey: ["todos"] }));
    streams.at(1)?.send(created);
    await settle();
    expect(events).toEqual([created]);
  });

  it("waits longer after each failure, at most half a minute, and starts over once connected", async () => {
    vi.spyOn(Math, "random").mockReturnValue(1);
    const { server, signals, listen } = setUp();
    server.reachable = false;
    listen();
    await settle();

    const attempts: number[] = [];
    for (const wait of [1000, 2000, 4000, 8000, 16_000, 30_000, 30_000]) {
      await settle(wait - 1);
      const before = server.requests.length;
      await settle(1);
      attempts.push(server.requests.length - before);
    }
    expect(attempts).toEqual([1, 1, 1, 1, 1, 1, 1]);

    server.reachable = true;
    await settle(30_000);
    expect(signals.at(-1)).toBe("open");
    server.reachable = false;
    await settle(STREAM_SILENCE_MS);
    const before = server.requests.length;
    await settle(1000);
    expect(server.requests.length).toBe(before + 1);
    vi.restoreAllMocks();
  });

  it("is not opened again when the server refuses it", async () => {
    const { server, errors, listen } = setUp();
    server.handler = () => failure("FORBIDDEN", "Not yours");
    listen();
    await settle(120_000);

    expect(server.requests).toHaveLength(1);
    expect(errors).toMatchObject([{ code: "FORBIDDEN", message: "Not yours" }]);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("says so when the given fetch cannot stream", async () => {
    const { server, errors, listen } = setUp();
    server.handler = () => new Response(null);
    listen();
    await settle();

    expect(errors).toMatchObject([{ reason: "unreadable", cause: new Error("This `fetch` cannot stream a response") }]);
  });
});

describe("a stream that is opened again by another screen", () => {
  it("refreshes what is older than the connection, and nothing newer", async () => {
    const { client, listen } = setUp();
    const { api, queryClient } = client;
    const older = api.todos.byId.queryKey({ params: { id: uuid(1) } });
    const newer = api.todos.byId.queryKey({ params: { id: uuid(2) } });
    listen();
    await settle();
    queryClient.setQueryData(older, todo(1));
    subscription?.unsubscribe();
    await settle(5000);
    expect(queryClient.getQueryState(older)?.isInvalidated).toBe(false);

    listen();
    queryClient.setQueryData(newer, todo(2), { updatedAt: Date.now() + 1 });
    await settle();

    expect(queryClient.getQueryState(older)?.isInvalidated).toBe(true);
    expect(queryClient.getQueryState(newer)?.isInvalidated).toBe(false);
  });

  it("refreshes nothing when the first one never opened, as when React starts a screen twice", async () => {
    const { invalidate, signals, listen } = setUp();
    listen();
    subscription?.unsubscribe();
    listen();
    await settle();

    expect(signals).toEqual(["connecting", "connecting", "open"]);
    expect(invalidate).not.toHaveBeenCalled();
  });

  it("refreshes what is older when the first attempts failed", async () => {
    const { server, invalidate, signals, listen } = setUp();
    server.reachable = false;
    listen();
    await settle();
    server.reachable = true;
    await settle(LONGEST_FIRST_RETRY_MS);

    expect(signals).toEqual(["connecting", "connecting", "open"]);
    expect(invalidate).toHaveBeenCalledOnce();
  });
});

describe("closing a stream", () => {
  it("happens when the user signs out, and a new one is opened for the next user", async () => {
    let token = "first";
    const { client, server, streams, events, listen } = setUp(online, () => ({ authorization: token }));
    listen();
    await settle();

    token = "second";
    await client.clear();
    streams.at(0)?.send(created);
    await settle();
    expect(events).toEqual([]);
    expect(streams.at(0)?.isCancelled).toBe(true);
    expect(server.requests.at(0)?.signal.aborted).toBe(true);

    await settle(LONGEST_FIRST_RETRY_MS);
    streams.at(1)?.send(created);
    await settle();
    expect(events).toEqual([created]);
    expect(server.requests.map(({ headers }) => headers["authorization"])).toEqual(["first", "second"]);
  });

  it("leaves no timer, request or reader behind", async () => {
    const { server, streams, listen } = setUp();
    listen();
    await settle();

    subscription?.unsubscribe();
    // An event that was on its way must not start the timer again.
    streams.at(0)?.send(created);
    await settle();

    expect(vi.getTimerCount()).toBe(0);
    expect(server.requests.at(0)?.signal.aborted).toBe(true);
    expect(streams.at(0)?.isCancelled).toBe(true);
  });

  it("leaves nothing behind while it waits to connect again", async () => {
    const { server, streams, listen } = setUp();
    listen();
    await settle();
    streams.at(0)?.close();
    await settle();

    subscription?.unsubscribe();
    await settle(60_000);

    expect(vi.getTimerCount()).toBe(0);
    expect(server.requests).toHaveLength(1);
  });

  it("gives back a body that arrives after the end, from a fetch that ignores its signal", async () => {
    const stream = new FakeStream();
    const { client } = createClientParts(
      withStandardAdapters({
        ...clientConfig(new FakeApi(() => failure("NOT_FOUND"))),
        fetch: () => new Promise((resolve) => setTimeout(() => resolve(stream.response), 100)),
      }),
      { queuesChanges: false, streamsAllowed: online },
    );
    const early = client.api.todos.changes.subscriptionOptions().signals.subscribe();
    await settle(50);
    early.unsubscribe();
    await settle(100);

    expect(stream.isCancelled).toBe(true);
    expect(vi.getTimerCount()).toBe(0);
  });
});

describe("pausing a stream", () => {
  it("closes it while offline, and catches up afterwards", async () => {
    const { server, streams, invalidate, signals, listen } = setUp();
    listen();
    await settle();

    onlineManager.setOnline(false);
    await settle(60_000);
    expect(signals).toEqual(["connecting", "open", "paused"]);
    expect(streams.at(0)?.isCancelled).toBe(true);
    expect(server.requests).toHaveLength(1);

    onlineManager.setOnline(true);
    await settle();
    expect(signals.slice(3)).toEqual(["connecting", "open"]);
    expect(invalidate).toHaveBeenCalledOnce();
  });

  it("closes it in the background when the client asks for that", async () => {
    const { signals, listen } = setUp(onlineAndFocused);
    focusManager.setFocused(false);
    listen();
    await settle();
    expect(signals).toEqual(["paused"]);

    focusManager.setFocused(true);
    await settle();
    expect(signals).toEqual(["paused", "connecting", "open"]);
  });
});
