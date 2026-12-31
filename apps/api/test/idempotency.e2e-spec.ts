import { Controller } from "@nestjs/common";
import { contract, defineHttp, item, parseOutput } from "@repo/contracts";
import { z } from "zod";

import { HttpHandler } from "../src/platform/contract/http-handler.decorator.js";
import { errorOf, type Reply, send, startApp, type TestApp } from "./support/test-app.js";

const KEY = "7f0f3f4e-6c1d-4d3a-9a53-2f7f5f1f7a10";
const SLOW_MS = 50;

const count = defineHttp({
  method: "POST",
  path: "/fixtures/count",
  input: { body: z.object({ fail: z.boolean() }) },
  output: item(z.number()),
  queueable: false,
});

let calls = 0;

@Controller()
class CountingController {
  /** Counts how often it really ran, slowly enough for a second request to overlap. */
  @HttpHandler(count)
  public async count(): Promise<number> {
    calls += 1;
    const current = calls;
    await new Promise((resolve) => setTimeout(resolve, SLOW_MS));
    if (current === 1 && shouldFailOnce) throw new Error("First attempt");
    return current;
  }
}

let shouldFailOnce = false;

describe("idempotency keys (e2e)", () => {
  let server: TestApp;

  beforeEach(async () => {
    calls = 0;
    shouldFailOnce = false;
    server = await startApp([CountingController]);
  });

  afterEach(async () => {
    await server.app.close();
  });

  /** Sends the counting request with a key. */
  const attempt = (key = KEY, fail = false): Promise<Reply> =>
    send(`${server.origin}/fixtures/count`, "POST", { fail }, { "idempotency-key": key });

  it("returns the first response again", async () => {
    const first = await attempt();
    const second = await attempt();

    expect(second.json).toEqual(first.json);
    expect(second.status).toBe(201);
    expect(calls).toBe(1);
  });

  it("does the work once when both requests arrive together", async () => {
    const replies = await Promise.all([attempt(), attempt(), attempt()]);

    expect(replies.map(({ json }) => parseOutput(count, json))).toEqual([1, 1, 1]);
    expect(calls).toBe(1);
  });

  it("knows a key again however it is written", async () => {
    const first = await attempt();
    expect((await attempt(KEY.toUpperCase())).json).toEqual(first.json);
    expect(calls).toBe(1);
  });

  it("answers a repeated removal like the first, and refuses another one", async () => {
    const { id } = parseOutput(contract.todos.create, (await send(`${server.origin}/todos`, "POST", { title: "x" })).json);
    const remove = (headers: Record<string, string>): Promise<Reply> =>
      send(`${server.origin}/todos/${id}`, "DELETE", undefined, headers);

    const first = await remove({ "idempotency-key": KEY });
    const second = await remove({ "idempotency-key": KEY });

    expect([first.status, second.status]).toEqual([200, 200]);
    expect(second.json).toEqual(first.json);
    expect((await remove({})).status).toBe(404);
  });

  it("lets a failed request be tried again", async () => {
    shouldFailOnce = true;
    const together = await Promise.all([attempt(), attempt()]);

    expect(together.map(({ status }) => status)).toEqual([500, 500]);
    expect((await attempt()).status).toBe(201);
    expect(calls).toBe(2);
  });

  it("finishes and remembers the change when the client hangs up", async () => {
    const options = {
      method: "POST",
      body: '{"fail":false}',
      headers: { "content-type": "application/json", "idempotency-key": KEY },
    };
    const abandoned = fetch(`${server.origin}/fixtures/count`, { ...options, signal: AbortSignal.timeout(SLOW_MS / 2) });

    await expect(abandoned).rejects.toThrow("timeout");
    expect(parseOutput(count, (await attempt()).json)).toBe(1);
  });

  it("refuses a key that was used for something else", async () => {
    await attempt();
    const otherBody = await attempt(KEY, true);
    const otherRoute = await send(`${server.origin}/todos`, "POST", { title: "x" }, { "idempotency-key": KEY });

    expect([otherBody.status, otherRoute.status]).toEqual([409, 409]);
    expect(errorOf(otherBody).code).toBe("IDEMPOTENCY_KEY_REUSED");
  });

  it("refuses a key that is not a UUID", async () => {
    expect((await attempt("1")).status).toBe(400);
  });

  it("runs every request without a key, or with a key on a method that does not use one", async () => {
    const url = `${server.origin}/fixtures/count`;
    await send(url, "POST", { fail: false });
    await send(url, "POST", { fail: false });
    const { id } = parseOutput(contract.todos.create, (await send(`${server.origin}/todos`, "POST", { title: "x" })).json);
    const replace = (title: string): Promise<Reply> =>
      send(`${server.origin}/todos/${id}`, "PUT", { title, done: true }, { "idempotency-key": KEY });

    expect(calls).toBe(2);
    expect([(await replace("a")).status, (await replace("b")).status]).toEqual([200, 200]);
  });
});
