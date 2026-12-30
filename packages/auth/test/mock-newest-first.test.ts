import type { Passkey } from "@repo/contracts";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";

import { createMemorySessionStore, createMockAuthGateway, DEMO_EMAILS, DEMO_PASSWORD } from "../src/mock/index";
import { newestFirst } from "../src/mock/mock-gateway";

const NOW = 1_800_000_000_000;

/** Passkeys made one millisecond apart, oldest first. */
function passkeysOldestFirst(count: number): Passkey[] {
  return Array.from({ length: count }, (_, index) => ({ id: `pk-${index}`, name: "Key", createdAt: NOW + index }));
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("newestFirst", () => {
  it("orders passkeys newest first, in a new list", () => {
    const stored = passkeysOldestFirst(3);

    const ordered = newestFirst(stored);

    expect(ordered.map(({ id }) => id)).toEqual(["pk-2", "pk-1", "pk-0"]);
    expect(stored.map(({ id }) => id)).toEqual(["pk-0", "pk-1", "pk-2"]);
    expect(ordered).not.toBe(stored);
  });

  it("works on a list it may not change", () => {
    expect(newestFirst(Object.freeze(passkeysOldestFirst(2))).map(({ id }) => id)).toEqual(["pk-1", "pk-0"]);
  });
});

describe("the passkeys list on a phone", () => {
  it("works where Array.prototype.toSorted fails, as in Expo Go's Hermes, which lacks it", async () => {
    let time = NOW;
    const gateway = createMockAuthGateway({ sessionStore: createMemorySessionStore(), now: () => time });
    await gateway.signIn({ email: DEMO_EMAILS.signsIn, password: DEMO_PASSWORD });
    await gateway.addPasskey();
    time += 1;
    await gateway.addPasskey();

    vi.spyOn(Array.prototype, "toSorted").mockImplementation(() => {
      throw new TypeError("undefined is not a function");
    });

    expect((await gateway.listPasskeys()).map(({ createdAt }) => createdAt)).toEqual([NOW + 1, NOW]);
  });
});
