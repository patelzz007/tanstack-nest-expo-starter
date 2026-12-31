import { batchEndpoint, type BatchCall, type BatchResult, contract, parseOutput } from "@repo/contracts";
import request from "supertest";

import { errorOf, type Reply, send, startApp, type TestApp } from "./support/test-app.js";

const { todos } = contract;
const ID = "0b0f3f4e-6c1d-4d3a-9a53-2f7f5f1f7a10";
const KEY = "7f0f3f4e-6c1d-4d3a-9a53-2f7f5f1f7a10";

describe("POST /batch (e2e)", () => {
  let server: TestApp;

  beforeEach(async () => {
    server = await startApp();
  });

  afterEach(async () => {
    vi.unstubAllGlobals();
    await server.app.close();
  });

  /** Sends a batch as it is. */
  const post = (calls: BatchCall[], headers: Record<string, string> = {}): Promise<Reply> =>
    send(`${server.origin}/batch`, "POST", { calls }, headers);

  /** Sends a batch and returns the results. */
  const run = async (calls: BatchCall[], headers: Record<string, string> = {}): Promise<BatchResult[]> =>
    parseOutput(batchEndpoint, (await post(calls, headers)).json);

  it("answers each read in order, as if it was sent alone", async () => {
    const [list, missing, search, health] = await run([
      { method: "GET", path: "/todos?limit=2" },
      { method: "GET", path: `/todos/${ID}` },
      { method: "QUERY", path: "/todos/search", body: { text: "oat" } },
      { method: "GET", path: "/health", body: "ignored, because the endpoint has no body" },
    ]);

    expect(list).toMatchObject({ status: 200, body: { success: true, meta: { limit: 2 } } });
    expect(missing).toMatchObject({ status: 404, body: { success: false, error: { code: "NOT_FOUND" } } });
    expect(search).toMatchObject({ status: 200, body: { data: [{ title: "Buy oat milk" }] } });
    expect(health?.status).toBe(200);
  });

  it("answers 200 itself and runs writes one after another", async () => {
    const reply = await post([
      { method: "POST", path: "/todos", body: { id: ID, title: "One" } },
      { method: "PATCH", path: `/todos/${ID}`, body: { title: "" } },
      { method: "PATCH", path: `/todos/${ID}`, body: { title: "Two" } },
      { method: "GET", path: `/todos/${ID}` },
    ]);
    const results = parseOutput(batchEndpoint, reply.json);

    expect(reply.status).toBe(200);
    expect(results.map(({ status }) => status)).toEqual([201, 400, 200, 200]);
    expect(results.at(-1)?.body).toMatchObject({ data: { title: "Two" } });
  });

  it("applies each call's own idempotency key, and ignores one on the batch", async () => {
    const create: BatchCall = { method: "POST", path: "/todos", body: { title: "Once" }, idempotencyKey: KEY };
    const [first] = await run([create], { "idempotency-key": KEY });
    const [second] = await run([create], { "idempotency-key": KEY });

    expect(second).toEqual(first);
    expect(
      parseOutput(todos.search, (await send(`${server.origin}/todos/search`, "QUERY", { text: "Once" })).json).data,
    ).toHaveLength(1);
  });

  it("refuses streams and itself without failing the other calls", async () => {
    const results = await run([
      { method: "GET", path: "/todos/changes" },
      { method: "GET", path: "/todos/Changes" },
      { method: "POST", path: "/batch", body: { calls: [] } },
      { method: "GET", path: "/health" },
    ]);

    expect(results.map(({ status }) => status)).toEqual([404, 404, 404, 200]);
  });

  it("changes nothing when a later path is half a letter, which cannot be encoded", async () => {
    const reply = await post([
      { method: "POST", path: "/todos", body: { id: ID, title: "One" } },
      { method: "GET", path: "/todos/\uD800" },
    ]);

    expect(reply.status).toBe(400);
    expect((await send(`${server.origin}/todos/${ID}`, "GET")).status).toBe(404);
  });

  it.each(["//evil.test/todos", "http://evil.test/todos", "/\\evil.test", "/todos\r\nX-Evil: 1"])(
    "refuses the path %j",
    async (path) => {
      const reply = await post([{ method: "GET", path }]);

      expect(reply.status).toBe(400);
      expect(Object.keys(errorOf(reply).fieldErrors)).toEqual(["body.calls[0].path"]);
    },
  );

  it("refuses more calls than the contract allows", async () => {
    const calls = Array.from({ length: 11 }, (): BatchCall => ({ method: "GET", path: "/health" }));

    expect((await post(calls)).status).toBe(400);
  });

  it("sends calls to this server, whatever the Host header says, with only the allowed headers", async () => {
    const calls: { url: string; headers: Record<string, string> }[] = [];
    const record: typeof fetch = (input, init) => {
      calls.push({ url: new Request(input).url, headers: Object.fromEntries(new Headers(init?.headers)) });
      return Promise.resolve(Response.json({ success: true, data: null, meta: {} }));
    };
    vi.stubGlobal("fetch", record);

    await request(server.origin)
      .post("/batch")
      .set({ host: "evil.test", authorization: "Bearer token", cookie: "session=1", "x-forwarded-host": "evil.test" })
      .send({ calls: [{ method: "GET", path: "/health" }] })
      .expect(200);

    expect(calls).toEqual([{ url: `${server.origin}/health`, headers: { authorization: "Bearer token" } }]);
  });

  it.each([
    { name: "gets no answer", answer: (): Promise<Response> => Promise.reject(new Error("connect ECONNREFUSED 127.0.0.1")) },
    { name: "gets no JSON", answer: (): Promise<Response> => Promise.resolve(new Response("<html>")) },
    { name: "gets no envelope", answer: (): Promise<Response> => Promise.resolve(Response.json({ ok: true })) },
  ])("reports a call that $name", async ({ answer }) => {
    vi.stubGlobal("fetch", answer);
    const { body } = await request(server.origin)
      .post("/batch")
      .send({ calls: [{ method: "GET", path: "/health" }] })
      .expect(200);
    const [result] = parseOutput(batchEndpoint, body);

    expect(result).toMatchObject({ status: 503, body: { error: { code: "SERVICE_UNAVAILABLE" } } });
    expect(JSON.stringify(result)).not.toContain("ECONNREFUSED");
  });
});
