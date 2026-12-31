// @vitest-environment node
// On the server there is no Web Storage: the stores read nothing and write nothing, and the browser render loads the
// preferences after mount. This runs in Node, not in a jsdom with its window removed.
import { describe, expect, it } from "vite-plus/test";

import {
  createLocalStorageGridPreferencesStore,
  createSessionStorageGridPreferencesStore,
} from "../web-storage-preferences-store";

describe.each([
  ["localStorage", createLocalStorageGridPreferencesStore],
  ["sessionStorage", createSessionStorageGridPreferencesStore],
])("the %s preferences store on the server", (_name, createStore) => {
  it("reads nothing, and writes and removes nothing without failing", async () => {
    const store = createStore();

    await expect(store.set("users", "text")).resolves.toBeUndefined();
    await expect(store.remove("users")).resolves.toBeUndefined();
    await expect(store.get("users")).resolves.toBeNull();
  });
});
