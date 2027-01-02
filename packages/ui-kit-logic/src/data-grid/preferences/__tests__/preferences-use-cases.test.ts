import { describe, expect, it } from "vite-plus/test";

import { createMemoryGridWarnings } from "../../adapters/grid-adapters";
import { createMemoryGridPreferencesStore } from "../../adapters/memory-preferences-store";
import type { GridPreferencesStore } from "../../ports/grid-ports";
import { serializeGridPreferences } from "../preferences-codec";
import { createDefaultGridPreferences, type GridPreferences } from "../preferences-document";
import { gridPreferencesKey, handleGridPreferencesCommand, loadGridPreferences } from "../preferences-use-cases";
import { PREFERENCES_WARNING_CODES } from "../preferences-warnings";

const USERS = { gridId: "users" };
const COLUMNS = ["name", "email"];

/** A store whose every call rejects with `reason`. */
function failingStore(reason: Error | string): GridPreferencesStore {
  return {
    get: (): Promise<string | null> => Promise.reject(reason),
    set: (): Promise<void> => Promise.reject(reason),
    remove: (): Promise<void> => Promise.reject(reason),
  };
}

describe("gridPreferencesKey", () => {
  it("is the grid id for the one local person, as today's DataTable keys its entry", () => {
    expect(gridPreferencesKey({ gridId: "users" })).toBe("users");
    expect(gridPreferencesKey({ gridId: "users", userId: null })).toBe("users");
  });

  it("names the user once there are users", () => {
    expect(gridPreferencesKey({ gridId: "users", userId: "u-1" })).toBe("users#user=u-1");
  });
});

describe("loadGridPreferences", () => {
  it("loads nothing when nothing is saved", async () => {
    const warnings = createMemoryGridWarnings();

    await expect(
      loadGridPreferences({ store: createMemoryGridPreferencesStore(), warnings }, USERS, COLUMNS),
    ).resolves.toBeNull();
    expect(warnings.list()).toEqual([]);
  });

  it("loads today's DataTable entry, migrated and reconciled, warning about the column it no longer has", async () => {
    const store = createMemoryGridPreferencesStore([
      ["users", '{"density":"comfortable","columnSizing":{"name":200,"nickname":90}}'],
    ]);
    const warnings = createMemoryGridWarnings();

    const preferences = await loadGridPreferences({ store, warnings }, USERS, COLUMNS);

    expect(preferences?.density).toBe("default");
    expect(preferences?.columns.widths).toEqual({ name: 200 });
    expect(preferences?.columns.order).toEqual(COLUMNS);
    expect(warnings.list().map((warning) => warning.code)).toEqual([PREFERENCES_WARNING_CODES.unknownColumn]);
  });

  it("loads a person's own entry, not the local one", async () => {
    const mine = { ...createDefaultGridPreferences({ gridId: "users", userId: "u-1" }), pageSize: 50 };
    const store = createMemoryGridPreferencesStore([
      ["users", '{"pageSize":10}'],
      ["users#user=u-1", serializeGridPreferences(mine)],
    ]);

    const preferences = await loadGridPreferences(
      { store, warnings: createMemoryGridWarnings() },
      { gridId: "users", userId: "u-1" },
      COLUMNS,
    );

    expect(preferences?.pageSize).toBe(50);
  });

  it("discards corrupted text with a warning, and the grid uses its defaults", async () => {
    const warnings = createMemoryGridWarnings();
    const store = createMemoryGridPreferencesStore([["users", "{oops"]]);

    await expect(loadGridPreferences({ store, warnings }, USERS, COLUMNS)).resolves.toBeNull();
    expect(warnings.list().map((warning) => warning.code)).toEqual([PREFERENCES_WARNING_CODES.discarded]);
  });

  it.each([new Error("SecurityError"), "denied"])(
    "warns and loads nothing when the store cannot be read (%s)",
    async (reason) => {
      const warnings = createMemoryGridWarnings();

      await expect(loadGridPreferences({ store: failingStore(reason), warnings }, USERS, COLUMNS)).resolves.toBeNull();
      expect(warnings.list().map((warning) => warning.code)).toEqual([PREFERENCES_WARNING_CODES.storeFailed]);
    },
  );

  it("rejects for duplicate current column ids", async () => {
    const store = createMemoryGridPreferencesStore([["users", "{}"]]);

    await expect(loadGridPreferences({ store, warnings: createMemoryGridWarnings() }, USERS, ["a", "a"])).rejects.toThrow(
      "Two columns have the id",
    );
  });
});

describe("handleGridPreferencesCommand", () => {
  it("saves the preferences, and loading them gives them back", async () => {
    const dependencies = { store: createMemoryGridPreferencesStore(), warnings: createMemoryGridWarnings() };
    const defaults = createDefaultGridPreferences(USERS);
    const preferences: GridPreferences = { ...defaults, density: "spacious", columns: { ...defaults.columns, order: COLUMNS } };

    await expect(handleGridPreferencesCommand(dependencies, { type: "save-grid-preferences", preferences })).resolves.toEqual({
      ok: true,
    });
    await expect(loadGridPreferences(dependencies, USERS, COLUMNS)).resolves.toEqual(preferences);
  });

  it("refuses to save a document that breaks its schema", async () => {
    const store = createMemoryGridPreferencesStore();
    const broken = { ...createDefaultGridPreferences(USERS), grouping: ["a", "a"] };

    await expect(
      handleGridPreferencesCommand(
        { store, warnings: createMemoryGridWarnings() },
        { type: "save-grid-preferences", preferences: broken },
      ),
    ).resolves.toEqual({ ok: false, error: "invalid" });
    await expect(store.get("users")).resolves.toBeNull();
  });

  it("resets the preferences, so the grid starts from its defaults", async () => {
    const dependencies = { store: createMemoryGridPreferencesStore([["users", "{}"]]), warnings: createMemoryGridWarnings() };

    await expect(handleGridPreferencesCommand(dependencies, { type: "reset-grid-preferences", scope: USERS })).resolves.toEqual({
      ok: true,
    });
    await expect(dependencies.store.get("users")).resolves.toBeNull();
  });

  it("reports a store that refuses to save or reset, with a warning, and never rejects", async () => {
    const warnings = createMemoryGridWarnings();
    const dependencies = { store: failingStore(new DOMException("Quota exceeded", "QuotaExceededError")), warnings };

    await expect(
      handleGridPreferencesCommand(dependencies, {
        type: "save-grid-preferences",
        preferences: createDefaultGridPreferences(USERS),
      }),
    ).resolves.toEqual({ ok: false, error: "store-failed" });
    await expect(handleGridPreferencesCommand(dependencies, { type: "reset-grid-preferences", scope: USERS })).resolves.toEqual({
      ok: false,
      error: "store-failed",
    });
    expect(warnings.list().map((warning) => warning.code)).toEqual([
      PREFERENCES_WARNING_CODES.storeFailed,
      PREFERENCES_WARNING_CODES.storeFailed,
    ]);
    expect(warnings.list().at(0)?.message).toContain("could not write");
    expect(warnings.list().at(1)?.message).toContain("could not remove");
  });
});
