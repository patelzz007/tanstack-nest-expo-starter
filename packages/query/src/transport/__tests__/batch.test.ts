import { contract } from "@repo/contracts";
import { describe, expect, it } from "vite-plus/test";

import { clientConfig, FakeApi, failure, type Handler, hold, success } from "../../../test/fake-api.js";
import { countingIds, todo, uuid } from "../../../test/fixtures.js";
import { createApiClient } from "../../api-client.js";
import { type ApiClient } from "../../client-parts.js";

const { todos } = contract;

/** Answers `byId` with the todo that was asked for, and changes with a todo. */
const answer: Handler = ({ method, path }) => {
  const index = Number(path.slice(-3));
  if (method === "GET") return success(todos.byId, todo(index));
  if (method === "DELETE") return success(todos.remove, { id: uuid(index) });
  return success(todos.create, todo(1));
};

/** A client on a fake API. */
function setUp(handler: Handler = answer): ApiClient & { server: FakeApi } {
  const server = new FakeApi(handler);
  return { server, ...createApiClient({ ...clientConfig(server), createId: countingIds() }) };
}

const byId = (index: number): { params: { id: string } } => ({ params: { id: uuid(index) } });

describe("batching", () => {
  it("sends the calls of one moment as one request and gives each its own answer", async () => {
    const { server, api } = setUp();

    const results = await Promise.all([api.todos.byId.call(byId(1)), api.todos.byId.call(byId(2))]);

    expect(results).toEqual([todo(1), todo(2)]);
    expect(server.requests).toMatchObject([
      {
        method: "POST",
        path: "/batch",
        body: {
          calls: [
            { method: "GET", path: `/todos/${uuid(1)}` },
            { method: "GET", path: `/todos/${uuid(2)}` },
          ],
        },
      },
    ]);
  });

  it("sends a single call as it is", async () => {
    const { server, api } = setUp();
    await api.todos.byId.call(byId(1));
    expect(server.requests).toMatchObject([{ method: "GET", path: `/todos/${uuid(1)}` }]);
  });

  it("sends reads and writes apart, with the key of each write in the batch", async () => {
    const { server, api } = setUp();

    await Promise.all([
      api.todos.byId.call(byId(1)),
      api.todos.create.call({ body: { title: "Milk" } }),
      api.todos.byId.call(byId(2)),
      api.todos.remove.call(byId(3)),
    ]);

    expect(server.requests.map(({ path }) => path)).toEqual(["/batch", "/batch"]);
    expect(server.log).toEqual([`GET /todos/${uuid(1)}`, `GET /todos/${uuid(2)}`, "POST /todos", `DELETE /todos/${uuid(3)}`]);
    expect(server.calls.map(({ key }) => key)).toEqual([undefined, undefined, uuid(100), uuid(101)]);
  });

  it("puts at most ten calls in one request", async () => {
    const { server, api } = setUp();
    await Promise.all(Array.from({ length: 11 }, (_, index) => api.todos.byId.call(byId(index))));
    expect(server.requests.map(({ path }) => path)).toEqual(["/batch", `/todos/${uuid(10)}`]);
  });

  it("leaves a call out that asks for it", async () => {
    const { server, api } = setUp();
    await Promise.all([
      api.todos.byId.call(byId(1), { batch: false }),
      api.todos.byId.call(byId(2)),
      api.todos.byId.call(byId(3)),
    ]);
    expect(server.requests.map(({ path }) => path)).toEqual([`/todos/${uuid(1)}`, "/batch"]);
  });

  it("fails only the call that failed", async () => {
    const { api } = setUp((call) => (call.path.endsWith("1") ? failure("NOT_FOUND") : answer(call)));

    const results = await Promise.allSettled([api.todos.byId.call(byId(1)), api.todos.byId.call(byId(2))]);

    expect(results).toMatchObject([
      { status: "rejected", reason: { code: "NOT_FOUND", status: 404 } },
      { status: "fulfilled", value: todo(2) },
    ]);
  });

  it("fails every call when the batch itself fails", async () => {
    const { server, api } = setUp();
    server.reachable = false;

    const results = await Promise.allSettled([api.todos.byId.call(byId(1)), api.todos.byId.call(byId(2))]);

    expect(results).toMatchObject([{ reason: { reason: "undelivered" } }, { reason: { reason: "undelivered" } }]);
  });

  it("reports a call the server left out of its answer", async () => {
    const { server, api } = setUp();
    const full = server.fetch;
    const short = createApiClient({
      ...clientConfig(server),
      fetch: async (url, init) => {
        await full(url, init);
        return Response.json({ success: true, data: [], meta: {} });
      },
    });

    const results = await Promise.allSettled([short.api.todos.byId.call(byId(1)), short.api.todos.byId.call(byId(2))]);

    expect(results).toMatchObject([{ reason: { reason: "undelivered" } }, { reason: { reason: "undelivered" } }]);
    expect(api).toBeDefined();
  });

  it("ends one call without ending the others", async () => {
    const held = hold<Response>();
    const { server, api } = setUp(async (call) => (call.path.endsWith("2") ? held.promise : answer(call)));
    const leaving = new AbortController();
    const left = api.todos.byId.call(byId(1), { signal: leaving.signal });
    const stayed = api.todos.byId.call(byId(2));
    await expect.poll(() => server.requests.length).toBe(1);

    leaving.abort();
    await expect(left).rejects.toMatchObject({ reason: "cancelled" });
    expect(server.requests.at(0)?.signal.aborted).toBe(false);

    held.resolve(success(todos.byId, todo(2)));
    expect(await stayed).toEqual(todo(2));
  });

  it("ends the request once nobody waits for it", async () => {
    const { server, api } = setUp(() => new Promise<Response>(() => undefined));
    const leaving = new AbortController();
    const calls = [1, 2].map((index) => api.todos.byId.call(byId(index), { signal: leaving.signal }));
    await expect.poll(() => server.requests.length).toBe(1);

    leaving.abort();

    await Promise.all(calls.map((call) => expect(call).rejects.toMatchObject({ reason: "cancelled" })));
    expect(server.requests.at(0)?.signal.aborted).toBe(true);
  });

  it("does not send a call that ended before its moment was over", async () => {
    const { server, api } = setUp();
    const leaving = new AbortController();
    const left = api.todos.byId.call(byId(1), { signal: leaving.signal });
    const stayed = api.todos.byId.call(byId(2));

    leaving.abort();

    await expect(left).rejects.toMatchObject({ reason: "cancelled" });
    await stayed;
    expect(server.log).toEqual([`GET /todos/${uuid(2)}`]);
  });
});
