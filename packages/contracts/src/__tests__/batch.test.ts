import { describe, expect, it } from "vite-plus/test";

import { todo, TODO_ID } from "../../test/fixtures.js";
import {
  BatchCallSchema,
  batchEndpoint,
  contract,
  encodeOutput,
  type ErrorEnvelope,
  listEndpoints,
  MAX_BATCH_CALLS,
  parseInput,
  parseOutput,
  toRequest,
} from "../index.js";

const failure: ErrorEnvelope = {
  success: false,
  error: { code: "NOT_FOUND", message: "No such todo", fieldErrors: {}, requestId: "req-1" },
};

describe("batchEndpoint", () => {
  it("carries requests made by toRequest, with their idempotency keys", () => {
    const calls = [
      toRequest(contract.todos.byId, { params: { id: TODO_ID } }),
      { ...toRequest(contract.todos.create, { body: { title: "Buy milk" } }), idempotencyKey: TODO_ID },
    ];
    const { body } = toRequest(batchEndpoint, { body: { calls } });

    expect(body).toEqual({ calls });
    expect(parseInput(batchEndpoint, { body }).body.calls).toEqual(calls);
  });

  it("returns one envelope per call, which the call's own endpoint can parse", () => {
    const results = [
      { status: 200, body: encodeOutput(contract.todos.byId, todo) },
      { status: 404, body: failure },
    ];
    const received = parseOutput(batchEndpoint, encodeOutput(batchEndpoint, results));

    expect(received).toEqual(results);
    expect(parseOutput(contract.todos.byId, received.at(0)?.body)).toEqual(todo);
  });

  it("takes between 1 and 10 calls", () => {
    const calls = Array.from({ length: MAX_BATCH_CALLS + 1 }, () => toRequest(contract.health.check));

    expect(batchEndpoint.input.safeParse({ body: { calls } }).success).toBe(false);
    expect(batchEndpoint.input.safeParse({ body: { calls: calls.slice(1) } }).success).toBe(true);
    expect(batchEndpoint.input.safeParse({ body: { calls: [] } }).success).toBe(false);
  });

  it("is not in the contract, so a batch cannot contain one", () => {
    expect(listEndpoints(contract).map(({ path }) => path)).not.toContain(batchEndpoint.path);
  });
});

describe("BatchCallSchema", () => {
  it.each([
    "https://evil.test/",
    "//evil.test/",
    "/\\evil.test",
    "todos",
    "/todos#x",
    "/to dos",
    "/todos/\uD800",
    "/todos?x=\uDC00",
  ])("rejects the path %s", (path) => {
    expect(BatchCallSchema.safeParse({ method: "GET", path }).success).toBe(false);
  });

  it("accepts a letter that takes two units", () => {
    expect(BatchCallSchema.safeParse({ method: "GET", path: "/todos/\u{1F95B}" }).success).toBe(true);
  });

  it("rejects a header the API would not expect", () => {
    expect(BatchCallSchema.safeParse({ method: "GET", path: "/", headers: {} }).success).toBe(false);
  });
});
