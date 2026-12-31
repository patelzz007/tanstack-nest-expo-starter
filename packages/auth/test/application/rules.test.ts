import { describe, expect, it } from "vite-plus/test";

import { AUTH_MESSAGES, passwordStrength, safeReturnTo } from "../../src/index";

describe("passwordStrength", () => {
  it.each([
    ["no rule met", "abc", "weak", "Weak", 0],
    ["one rule met", "abc1", "weak", "Weak", 20],
    ["two rules met", "Abc1", "fair", "Fair", 40],
    ["three rules met", "Abc1!", "fair", "Fair", 60],
    ["all four, short of 20 characters", "Fake-gateway-79", "good", "Good", 80],
    ["all four, at 20 characters", "Fake-gateway-passp-9", "strong", "Strong", 100],
  ])("rates %s", (_case, password, level, label, percent) => {
    expect(passwordStrength(password)).toMatchObject({ level, label, percent });
  });

  it("lists the checklist in order with what is met", () => {
    expect(passwordStrength("Abc1").checks.map(({ id, isMet }) => [id, isMet])).toEqual([
      ["length", false],
      ["case", true],
      ["number", true],
      ["symbol", false],
    ]);
  });

  it("counts an emoji as one character towards strong", () => {
    expect(passwordStrength(`Aa1!${"a".repeat(15)}😀`).level).toBe("strong");
    expect(passwordStrength(`Aa1!${"a".repeat(14)}😀`).level).toBe("good");
  });
});

describe("safeReturnTo", () => {
  it("keeps a path on this site", () => {
    expect(safeReturnTo("/todos?page=2")).toBe("/todos?page=2");
  });

  it.each([undefined, "//evil.example", "https://evil.example", "/auth/login"])("refuses %j", (candidate) => {
    expect(safeReturnTo(candidate)).toBeUndefined();
  });
});

describe("AUTH_MESSAGES", () => {
  it("rounds a wait up to whole minutes, and never says 0", () => {
    expect(AUTH_MESSAGES.tooManyAttempts(61_000)).toBe("Too many attempts. Try again in 2 minutes.");
    expect(AUTH_MESSAGES.tooManyAttempts(0)).toBe("Too many attempts. Try again in 1 minute.");
  });

  it("say the same after registering for any address", () => {
    expect(AUTH_MESSAGES.registered("sam@example.com")).toBe(
      "We sent a link to sam@example.com. Open it to finish creating your account. If you already have one, the email says how to sign in.",
    );
  });
});
