import { describe, expect, it } from "vite-plus/test";

import { decodeFakeToken, decodeFakeValue, encodeFakeValue, FakeSessionRecordSchema } from "../src/testing/fake-tokens";

const NOW = 1_800_000_000_000;

describe("fake tokens", () => {
  it("are fake. and base64url, safe in a URL and a cookie", () => {
    const token = encodeFakeValue({ purpose: "magicLink", email: "alex@example.com", expiresAt: NOW + 1 });

    expect(token).toMatch(/^fake\.[A-Za-z0-9_-]+$/u);
    expect(decodeFakeToken(token, "magicLink", NOW)).toEqual({
      purpose: "magicLink",
      email: "alex@example.com",
      expiresAt: NOW + 1,
    });
  });

  it("carry a name in any script, an emoji included, unchanged", () => {
    const name = "Zoë Łukasz 渡辺 😀";
    const token = encodeFakeValue({ purpose: "verifyEmail", email: "zoe@example.com", name, expiresAt: NOW + 1 });

    expect(token).toMatch(/^fake\.[A-Za-z0-9_-]+$/u);
    expect(decodeFakeToken(token, "verifyEmail", NOW)?.name).toBe(name);
  });

  it("are refused once expired, for another purpose, or when they are not tokens", () => {
    const token = encodeFakeValue({ purpose: "resetPassword", email: "alex@example.com", expiresAt: NOW });

    expect(decodeFakeToken(token, "resetPassword", NOW)).toBeUndefined();
    expect(decodeFakeToken(token, "resetPassword", NOW - 1)).toBeDefined();
    expect(decodeFakeToken(token, "magicLink", NOW - 1)).toBeUndefined();
    expect(decodeFakeToken("fake.expired", "resetPassword", NOW)).toBeUndefined();
    expect(decodeFakeToken("abc", "resetPassword", NOW)).toBeUndefined();
  });

  it("read text that is not base64 or not JSON as nothing", () => {
    expect(decodeFakeValue("fake.%%%", FakeSessionRecordSchema)).toBeUndefined();
    expect(decodeFakeValue(`fake.${btoa("{not json")}`, FakeSessionRecordSchema)).toBeUndefined();
  });
});
