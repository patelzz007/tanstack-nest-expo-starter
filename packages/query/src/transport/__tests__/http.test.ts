import { BATCH_CALL_TIMEOUT_MS, contract, defineHttp, item } from "@repo/contracts";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { z } from "zod";

import { clientConfig, FakeApi, failure, success } from "../../../test/fake-api.js";
import { countingIds, page, todo, uuid } from "../../../test/fixtures.js";
import { createApiClient } from "../../api-client.js";
import { type ApiClient } from "../../client-parts.js";
import { RequestError, toRequestError } from "../../request-error.js";
import { Connection } from "../connection.js";

const { todos, health } = contract;

/** Waits for a call to fail and returns its error, which must be the package's own. */
async function failureOf<TResult>(call: Promise<TResult>): Promise<RequestError> {
  try {
    await call;
  } catch (error) {
    if (error instanceof RequestError) return error;
  }
  throw new Error("Expected a RequestError");
}

/** A client whose API answers every call with `response`. */
function clientFor(response: () => Response): ApiClient & { server: FakeApi } {
  const server = new FakeApi(response);
  return { server, ...createApiClient({ ...clientConfig(server), createId: countingIds() }) };
}

describe("call", () => {
  it("sends the contract's method, path, query and body, and returns the data", async () => {
    const { server, api } = clientFor(() => success(todos.search, page([todo(1)], "next")));

    const result = await api.todos.search.call({ query: { limit: 5 }, body: { text: "milk" } });

    expect(result).toEqual(page([todo(1)], "next"));
    expect(server.requests).toMatchObject([
      { method: "QUERY", url: "https://api.test/todos/search?limit=5", body: { text: "milk" } },
    ]);
    expect(server.requests.at(0)?.headers).toEqual({ accept: "application/json", "content-type": "application/json" });
  });

  it("sends a key with the methods that need one, and lets the caller choose it", async () => {
    const { server, api } = clientFor(() => success(todos.create, todo(1)));

    await api.todos.create.call({ body: { title: "Milk" } });
    await api.todos.create.call({ body: { title: "Milk" } }, { idempotencyKey: uuid(7) });
    expect(server.calls.map(({ key }) => key)).toEqual([uuid(100), uuid(7)]);

    server.handler = () => success(todos.remove, { id: uuid(1) });
    await api.todos.remove.call({ params: { id: uuid(1) } });
    expect(server.calls.at(-1)?.key).toBe(uuid(102));
    server.handler = () => success(todos.replace, todo(1));
    await api.todos.replace.call({ params: { id: uuid(1) }, body: { title: "Milk", done: true } });
    expect(server.calls.at(-1)?.key).toBeUndefined();
  });

  it("adds the configured headers to every request and joins the base URL cleanly", async () => {
    const server = new FakeApi(() => success(todos.byId, todo(1)));
    const { api } = createApiClient({
      ...clientConfig(server),
      baseUrl: "https://api.test/",
      headers: async () => ({ authorization: "Bearer token" }),
    });

    await api.todos.byId.call({ params: { id: uuid(1) } });

    expect(server.requests.at(0)).toMatchObject({ path: `/todos/${uuid(1)}`, headers: { authorization: "Bearer token" } });
  });

  it("fails with its own error, and sends nothing, when a header cannot be made", async () => {
    const server = new FakeApi(() => success(todos.byId, todo(1)));
    const { api } = createApiClient({
      ...clientConfig(server),
      headers: () => {
        throw new Error("No key");
      },
    });

    const error = await failureOf(api.todos.byId.call({ params: { id: uuid(1) } }, { batch: false }));

    expect(error.reason).toBe("undelivered");
    expect(server.requests).toEqual([]);
  });

  it("does not follow a redirect, which would carry the headers to another address", async () => {
    const { server, api } = clientFor(() => success(todos.byId, todo(1)));

    await api.todos.byId.call({ params: { id: uuid(1) } });

    expect(server.requests).toMatchObject([{ redirect: "error" }]);
  });

  it("uses the global fetch and crypto unless others are given", async () => {
    const server = new FakeApi(() => success(todos.create, todo(1)));
    vi.stubGlobal("fetch", server.fetch);
    const { api, createId } = createApiClient({ baseUrl: "https://api.test", onChangeFailed: () => undefined });

    await api.todos.create.call({ body: { title: "Milk" } });
    vi.unstubAllGlobals();

    expect(z.uuid().safeParse(server.calls.at(0)?.key).success).toBe(true);
    expect(z.uuid().safeParse(createId()).success).toBe(true);
  });
});

describe("failures", () => {
  it("carries the error of the envelope", async () => {
    const { api } = clientFor(() => failure("VALIDATION_FAILED", "Not valid", { "body.title": ["Too rude"] }));

    const error = await failureOf(api.todos.create.call({ body: { title: "Milk" } }));

    expect(error).toMatchObject({
      name: "RequestError",
      reason: "rejected",
      status: 400,
      code: "VALIDATION_FAILED",
      message: "Not valid",
      fieldErrors: { "body.title": ["Too rude"] },
      requestId: "request-1",
      retryable: false,
    });
  });

  it.each([
    { status: 502, code: "SERVICE_UNAVAILABLE", retryable: true },
    { status: 404, code: "INTERNAL_ERROR", retryable: false },
  ])("understands a $status that did not come from the API", async ({ status, code, retryable }) => {
    const { api } = clientFor(() => new Response("<html>", { status }));

    expect(await failureOf(api.health.check.call())).toMatchObject({ reason: "rejected", status, code, retryable });
  });

  it("refuses an answer that does not match the contract", async () => {
    const { api } = clientFor(() => Response.json({ success: true, data: { status: "odd" }, meta: {} }));

    expect(await failureOf(api.health.check.call())).toMatchObject({ reason: "unreadable", status: 200, retryable: false });
  });

  it("takes an answer that is not from our API for none, whatever its status says", async () => {
    const { api } = clientFor(() => new Response("<html>Sign in to this network"));

    expect(await failureOf(api.health.check.call())).toMatchObject({ reason: "undelivered", undecided: true });
  });

  it("reports input that does not match by field, without sending it", async () => {
    const { server, api } = clientFor(() => success(todos.create, todo(1)));

    const error = await failureOf(api.todos.create.call({ body: { title: " " } }));

    expect(error).toMatchObject({
      reason: "invalid",
      code: "VALIDATION_FAILED",
      fieldErrors: { "body.title": ["Enter a title"] },
    });
    expect(error.retryable).toBe(false);
    expect(server.requests).toEqual([]);
  });

  it("reports a value that cannot stand in a path", async () => {
    const endpoint = defineHttp({
      method: "GET",
      path: "/files/:name",
      input: { params: z.object({ name: z.string() }) },
      output: item(z.string()),
      queueable: false,
    });
    const server = new FakeApi(() => success(endpoint, "text"));
    const connection = new Connection({ ...clientConfig(server), headers: () => ({}), timeoutMs: 1000 });

    expect(await failureOf(connection.send(endpoint, { params: { name: ".." } }, {}))).toMatchObject({
      reason: "invalid",
      fieldErrors: {},
    });
  });

  it("treats a lost connection as undelivered, also halfway through the answer", async () => {
    const { server, api } = clientFor(() => success(health.check, { status: "ok", uptime: 1, timestamp: 1 }));
    server.reachable = false;
    expect(await failureOf(api.health.check.call())).toMatchObject({ reason: "undelivered", status: 0, retryable: true });

    server.reachable = true;
    server.handler = () => new Response(new ReadableStream({ start: (controller) => controller.error("reset") }));
    const error = await failureOf(api.health.check.call());
    expect(error).toMatchObject({ reason: "undelivered", cause: new Error("reset") });
  });

  it("turns anything else that is thrown into the same error", () => {
    expect(toRequestError(new Error("A bug"))).toMatchObject({ reason: "unreadable", cause: new Error("A bug") });
  });
});

describe("time limit and cancelling", () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  it("gives up on an answer that does not come, and leaves no timer", async () => {
    const server = new FakeApi(() => new Promise<Response>(() => undefined));
    const { api } = createApiClient({ ...clientConfig(server), timeoutMs: 5000 });
    const error = failureOf(api.health.check.call(undefined, { batch: false }));

    await vi.advanceTimersByTimeAsync(5000);

    expect(await error).toMatchObject({ reason: "undelivered" });
    expect(vi.getTimerCount()).toBe(0);
  });

  it("gives a batch of changes the time the API may take for all of them, one after another", async () => {
    const server = new FakeApi(() => new Promise<Response>(() => undefined));
    const { api } = createApiClient({ ...clientConfig(server), timeoutMs: 5000 });
    const remove = (index: number): Promise<RequestError> => failureOf(api.todos.remove.call({ params: { id: uuid(index) } }));
    const errors = Promise.all([remove(1), remove(2), remove(3)]);
    const reads = Promise.all([failureOf(api.health.check.call()), failureOf(api.todos.list.call())]);

    // The API runs reads together, so they need no more time than one.
    await vi.advanceTimersByTimeAsync(5000);
    expect(await reads).toMatchObject([{ reason: "undelivered" }, { reason: "undelivered" }]);
    await vi.advanceTimersByTimeAsync(2 * BATCH_CALL_TIMEOUT_MS - 1);
    expect(server.requests.map(({ signal }) => signal.aborted)).toEqual([true, false]);

    await vi.advanceTimersByTimeAsync(1);
    expect(await errors).toMatchObject([{ reason: "undelivered" }, { reason: "undelivered" }, { reason: "undelivered" }]);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("stops when the caller does, before, while and after the headers arrive", async () => {
    const server = new FakeApi(() => new Promise<Response>(() => undefined));
    const { api } = createApiClient(clientConfig(server));
    const aborted = new AbortController();
    aborted.abort();
    expect(await failureOf(api.health.check.call({}, { signal: aborted.signal }))).toMatchObject({ reason: "cancelled" });
    expect(server.requests).toEqual([]);

    const waiting = new AbortController();
    const first = failureOf(api.health.check.call({}, { signal: waiting.signal, batch: false }));
    await vi.advanceTimersByTimeAsync(0);
    waiting.abort();
    expect(await first).toMatchObject({ reason: "cancelled", retryable: false });

    const reading = new AbortController();
    server.handler = () =>
      new Response(
        new ReadableStream({
          start: (controller) => reading.signal.addEventListener("abort", () => controller.error(new Error("Aborted"))),
        }),
      );
    const second = failureOf(api.health.check.call({}, { signal: reading.signal, batch: false }));
    await vi.advanceTimersByTimeAsync(0);
    reading.abort();
    expect(await second).toMatchObject({ reason: "cancelled" });
    expect(vi.getTimerCount()).toBe(0);
  });
});
