import { describe, expect, it } from "vite-plus/test";

import { healthResponseSchema } from "../src/index.js";

const healthy = { status: "ok", uptime: 12.5, timestamp: 1_767_323_045_000 };

describe("healthResponseSchema", () => {
  it("accepts a healthy response", () => {
    expect(healthResponseSchema.parse(healthy)).toEqual(healthy);
  });

  it.each([
    ["a status other than ok", { ...healthy, status: "down" }],
    ["a negative uptime", { ...healthy, uptime: -1 }],
    ["a timestamp that is not epoch milliseconds", { ...healthy, timestamp: "2026-01-02T03:04:05.000Z" }],
    ["a missing field", { status: "ok", uptime: 1 }],
  ])("rejects %s", (_reason, response) => {
    expect(healthResponseSchema.safeParse(response).success).toBe(false);
  });
});
