import { WHEN_UNLOCKED_THIS_DEVICE_ONLY } from "expo-secure-store";

import {
  createSecureSessionStore,
  createSecureStoreItem,
  SESSION_KEY,
} from "../../../src/features/auth/infrastructure/secure-session-store";
import { calls, failNext, store, stored } from "../../expo-secure-store-fake";

describe("the session in secure storage", () => {
  it("keeps the session under its own key, for this phone only and while it is unlocked", async () => {
    const sessions = createSecureSessionStore();

    await sessions.write("fake.session");

    expect(stored(SESSION_KEY)).toBe("fake.session");
    expect(await sessions.read()).toBe("fake.session");
    expect(calls()).toEqual([
      { kind: "set", key: "auth.session", options: { keychainAccessible: WHEN_UNLOCKED_THIS_DEVICE_ONLY } },
      { kind: "get", key: "auth.session", options: { keychainAccessible: WHEN_UNLOCKED_THIS_DEVICE_ONLY } },
    ]);
  });

  it("reads what an earlier launch stored, and nothing on a new phone", async () => {
    expect(await createSecureSessionStore().read()).toBeNull();

    store(SESSION_KEY, "from before");

    expect(await createSecureSessionStore().read()).toBe("from before");
  });

  it("forgets the session when cleared", async () => {
    const sessions = createSecureSessionStore();
    await sessions.write("fake.session");

    await sessions.clear();

    expect(stored(SESSION_KEY)).toBeUndefined();
    expect(await sessions.read()).toBeNull();
  });

  it("counts a value it cannot decrypt as no session, and deletes it so the next read works", async () => {
    store(SESSION_KEY, "encrypted with a key that is gone");
    failNext("get", new Error("Could not decrypt the value"));
    const sessions = createSecureSessionStore();

    expect(await sessions.read()).toBeNull();

    expect(stored(SESSION_KEY)).toBeUndefined();
    expect(calls().map(({ kind }) => kind)).toEqual(["get", "delete"]);
    expect(await sessions.read()).toBeNull();
  });

  it("still counts it as no session when deleting it fails too", async () => {
    store(SESSION_KEY, "unreadable");
    failNext("get", new Error("Could not decrypt the value"));
    failNext("delete", new Error("The keystore is unavailable"));

    expect(await createSecureSessionStore().read()).toBeNull();
    expect(stored(SESSION_KEY)).toBe("unreadable");
  });

  it("lets a failed write fail, because the session would not survive a restart", async () => {
    failNext("set", new Error("The keychain is full"));

    await expect(createSecureSessionStore().write("fake.session")).rejects.toThrow("The keychain is full");
  });

  it("keeps any other value of the feature under the key it is given", async () => {
    const item = createSecureStoreItem("auth.other");

    await item.write("on");

    expect(stored("auth.other")).toBe("on");
    expect(stored(SESSION_KEY)).toBeUndefined();
  });
});
