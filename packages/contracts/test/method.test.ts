import { describe, expect, it } from "vite-plus/test";

import { HttpMethodSchema, IdempotencyKeySchema, isReadMethod, needsIdempotencyKey } from "../src/index.js";

describe("methods", () => {
  it("sorts reads from writes", () => {
    expect(HttpMethodSchema.options.filter(isReadMethod)).toEqual(["GET", "QUERY"]);
  });

  it("asks for an idempotency key where a repeat would not be answered like the first request", () => {
    expect(HttpMethodSchema.options.filter(needsIdempotencyKey)).toEqual(["POST", "PATCH", "DELETE"]);
  });
});

describe("IdempotencyKeySchema", () => {
  it("reads one key the same way in capitals and in small letters", () => {
    const key = "7f0f3f4e-6c1d-4d3a-9a53-2f7f5f1f7a10";
    expect(IdempotencyKeySchema.parse(key.toUpperCase())).toBe(key);
  });
});
