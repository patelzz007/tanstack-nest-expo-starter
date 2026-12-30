import { describe, expect, it } from "vite-plus/test";

import { decodeMockToken, decodeMockValue, encodeMockValue, MockSessionRecordSchema } from "../src/mock/mock-tokens";

const NOW = 1_800_000_000_000;

describe("mock tokens", () => {
  it("are mock. and base64url, safe in a URL and a cookie", () => {
    const token = encodeMockValue({ purpose: "magicLink", email: "alex@example.com", expiresAt: NOW + 1 });

    expect(token).toMatch(/^mock\.[A-Za-z0-9_-]+$/u);
    expect(decodeMockToken(token, "magicLink", NOW)).toEqual({
      purpose: "magicLink",
      email: "alex@example.com",
      expiresAt: NOW + 1,
    });
  });

  it("carry a name in any script, an emoji included, unchanged", () => {
    const name = "Zoë Łukasz 渡辺 😀";
    const token = encodeMockValue({ purpose: "verifyEmail", email: "zoe@example.com", name, expiresAt: NOW + 1 });

    expect(token).toMatch(/^mock\.[A-Za-z0-9_-]+$/u);
    expect(decodeMockToken(token, "verifyEmail", NOW)?.name).toBe(name);
  });

  it("are refused once expired, for another purpose, or when they are not tokens", () => {
    const token = encodeMockValue({ purpose: "resetPassword", email: "alex@example.com", expiresAt: NOW });

    expect(decodeMockToken(token, "resetPassword", NOW)).toBeUndefined();
    expect(decodeMockToken(token, "resetPassword", NOW - 1)).toBeDefined();
    expect(decodeMockToken(token, "magicLink", NOW - 1)).toBeUndefined();
    expect(decodeMockToken("mock.expired", "resetPassword", NOW)).toBeUndefined();
    expect(decodeMockToken("abc", "resetPassword", NOW)).toBeUndefined();
  });

  it("read text that is not base64 or not JSON as nothing", () => {
    expect(decodeMockValue("mock.%%%", MockSessionRecordSchema)).toBeUndefined();
    expect(decodeMockValue(`mock.${btoa("{not json")}`, MockSessionRecordSchema)).toBeUndefined();
  });
});
