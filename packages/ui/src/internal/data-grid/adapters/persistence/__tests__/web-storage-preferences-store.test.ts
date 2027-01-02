import {
  createMemoryGridWarnings,
  createDefaultGridPreferences,
  handleGridPreferencesCommand,
  loadGridPreferences,
  PREFERENCES_WARNING_CODES,
} from "@repo/ui-kit-logic";

// @vitest-environment jsdom
// The browser's preferences stores: text in, text out, under a prefix; a full or blocked storage rejects, and the use
// cases turn that into a warning; the old DataTable's entry is read and migrated by a grid with the same key.
import {
  createLocalStorageGridPreferencesStore,
  createSessionStorageGridPreferencesStore,
  DEFAULT_PREFERENCES_STORAGE_PREFIX,
} from "../web-storage-preferences-store";

afterEach((): void => {
  vi.restoreAllMocks();
  window.localStorage.clear();
  window.sessionStorage.clear();
});

describe.each([
  ["localStorage", createLocalStorageGridPreferencesStore, (): Storage => window.localStorage],
  ["sessionStorage", createSessionStorageGridPreferencesStore, (): Storage => window.sessionStorage],
])("the %s preferences store", (_name, createStore, storage) => {
  it("reads nothing for a key that holds nothing", async () => {
    await expect(createStore().get("users")).resolves.toBeNull();
  });

  it("keeps text under the prefixed key, and forgets it", async () => {
    const store = createStore();

    await store.set("users", "text");

    expect(storage().getItem(`${DEFAULT_PREFERENCES_STORAGE_PREFIX}users`)).toBe("text");
    await expect(store.get("users")).resolves.toBe("text");
    await store.remove("users");
    await expect(store.get("users")).resolves.toBeNull();
  });

  it("keeps apart stores with different prefixes", async () => {
    await createStore({ prefix: "admin:" }).set("users", "admin");

    await expect(createStore({ prefix: "merchant:" }).get("users")).resolves.toBeNull();
    await expect(createStore({ prefix: "admin:" }).get("users")).resolves.toBe("admin");
  });

  it("rejects when the quota is exceeded, and saving reports it with a warning", async () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation((): void => {
      throw new DOMException("The quota has been exceeded.", "QuotaExceededError");
    });
    const warnings = createMemoryGridWarnings();

    await expect(createStore().set("users", "text")).rejects.toThrow("quota");
    await expect(
      handleGridPreferencesCommand(
        { store: createStore(), warnings },
        { type: "save-grid-preferences", preferences: createDefaultGridPreferences({ gridId: "users" }) },
      ),
    ).resolves.toEqual({ ok: false, error: "store-failed" });
    expect(warnings.list().map((warning) => warning.code)).toEqual([PREFERENCES_WARNING_CODES.storeFailed]);
  });

  it("discards corrupted JSON with a warning when loading", async () => {
    storage().setItem(`${DEFAULT_PREFERENCES_STORAGE_PREFIX}users`, '{"columnOrder": [');
    const warnings = createMemoryGridWarnings();

    await expect(loadGridPreferences({ store: createStore(), warnings }, { gridId: "users" }, ["name"])).resolves.toBeNull();
    expect(warnings.list().map((warning) => warning.code)).toEqual([PREFERENCES_WARNING_CODES.discarded]);
  });
});

describe("a browser that blocks storage", () => {
  it("rejects every call, and loading warns and gives the defaults", async () => {
    vi.spyOn(window, "localStorage", "get").mockImplementation((): Storage => {
      throw new DOMException("The operation is insecure.", "SecurityError");
    });
    const store = createLocalStorageGridPreferencesStore();
    const warnings = createMemoryGridWarnings();

    await expect(store.get("users")).rejects.toThrow("insecure");
    await expect(store.set("users", "x")).rejects.toThrow("insecure");
    await expect(store.remove("users")).rejects.toThrow("insecure");
    await expect(loadGridPreferences({ store, warnings }, { gridId: "users" }, ["name"])).resolves.toBeNull();
    expect(warnings.list().map((warning) => warning.code)).toEqual([PREFERENCES_WARNING_CODES.storeFailed]);
  });
});

describe("an entry the old DataTable saved", () => {
  it("is read and migrated by the localStorage store under the same key", async () => {
    // The old table kept its entry as JSON under `datatable:v2:<namespace>:<key>`, the default namespace here.
    window.localStorage.setItem(
      "datatable:v2:default:users",
      JSON.stringify({ density: "comfortable", columnSizing: { name: 220 }, pageSize: 50 }),
    );
    const warnings = createMemoryGridWarnings();

    const preferences = await loadGridPreferences(
      { store: createLocalStorageGridPreferencesStore(), warnings },
      { gridId: "users" },
      ["name", "email"],
    );

    expect(preferences).toMatchObject({ version: 1, density: "default", pageSize: 50, columns: { widths: { name: 220 } } });
    expect(warnings.list()).toEqual([]);
  });
});
