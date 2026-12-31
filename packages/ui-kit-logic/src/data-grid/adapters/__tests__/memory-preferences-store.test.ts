import { describe, expect, it } from "vite-plus/test";

import { createMemoryGridPreferencesStore } from "../memory-preferences-store";

describe("createMemoryGridPreferencesStore", () => {
  it("reads nothing for a key that holds nothing", async () => {
    await expect(createMemoryGridPreferencesStore().get("users")).resolves.toBeNull();
  });

  it("reads back what was set, and forgets what was removed", async () => {
    const store = createMemoryGridPreferencesStore();

    await store.set("users", "one");
    await store.set("users", "two");
    await expect(store.get("users")).resolves.toBe("two");

    await store.remove("users");
    await expect(store.get("users")).resolves.toBeNull();
    await expect(store.remove("users")).resolves.toBeUndefined();
  });

  it("starts from the entries it is given, and never shares them with the caller", async () => {
    const seed = new Map([["users", "seeded"]]);
    const store = createMemoryGridPreferencesStore(seed);

    seed.set("users", "changed");

    await expect(store.get("users")).resolves.toBe("seeded");
  });

  it("keeps keys that look like object properties as plain keys", async () => {
    const store = createMemoryGridPreferencesStore();

    await store.set("__proto__", "safe");

    await expect(store.get("__proto__")).resolves.toBe("safe");
    await expect(store.get("constructor")).resolves.toBeNull();
  });
});
