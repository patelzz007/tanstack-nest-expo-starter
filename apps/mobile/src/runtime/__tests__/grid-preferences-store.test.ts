import {
  createDefaultGridPreferences,
  createMemoryGridWarnings,
  handleGridPreferencesCommand,
  loadGridPreferences,
  type GridPreferencesDependencies,
  type GridPreferencesStore,
  type MemoryGridWarnings,
} from "@repo/ui-kit-logic";

import { asyncStorage } from "../../../test/fake-phone";
import {
  createPhoneGridPreferencesStore,
  GRID_PREFERENCES_KEY_PREFIX,
  phoneGridPreferencesStore,
} from "../grid-preferences-store";

const SCOPE = { gridId: "orders" };

/** The grid preferences use cases' ports over `store`, with warnings kept in memory. */
function dependenciesOver(store: GridPreferencesStore): GridPreferencesDependencies & { readonly warnings: MemoryGridWarnings } {
  return { store, warnings: createMemoryGridWarnings() };
}

describe("the phone's grid preferences store", () => {
  it("keeps a grid's preferences in AsyncStorage, under the grid's own prefix", async () => {
    const dependencies = dependenciesOver(phoneGridPreferencesStore);

    const saved = await handleGridPreferencesCommand(dependencies, {
      type: "save-grid-preferences",
      preferences: { ...createDefaultGridPreferences(SCOPE), density: "compact", pageSize: 20 },
    });
    const loaded = await loadGridPreferences(dependencies, SCOPE, ["customer", "total"]);

    expect(saved).toEqual({ ok: true });
    expect(loaded).toMatchObject({ gridId: "orders", density: "compact", pageSize: 20 });
    expect(await asyncStorage.getItem(`${GRID_PREFERENCES_KEY_PREFIX}orders`)).toContain('"density":"compact"');
    expect(await asyncStorage.getItem("orders")).toBeNull();
    expect(dependencies.warnings.list()).toEqual([]);
  });

  it("forgets them on reset, and reads nothing for a grid that saved nothing", async () => {
    const dependencies = dependenciesOver(phoneGridPreferencesStore);
    await handleGridPreferencesCommand(dependencies, {
      type: "save-grid-preferences",
      preferences: createDefaultGridPreferences(SCOPE),
    });

    const reset = await handleGridPreferencesCommand(dependencies, { type: "reset-grid-preferences", scope: SCOPE });

    expect(reset).toEqual({ ok: true });
    expect(await loadGridPreferences(dependencies, SCOPE, ["customer"])).toBeNull();
    expect(await loadGridPreferences(dependencies, { gridId: "never-saved" }, ["customer"])).toBeNull();
  });

  it("lets the use cases report a storage that fails, never failing the grid", async () => {
    const broken = createPhoneGridPreferencesStore({
      getItem: async () => Promise.reject(new Error("disk full")),
      setItem: async () => Promise.reject(new Error("disk full")),
      removeItem: async () => Promise.reject(new Error("disk full")),
    });
    const dependencies = dependenciesOver(broken);

    const loaded = await loadGridPreferences(dependencies, SCOPE, ["customer"]);
    const saved = await handleGridPreferencesCommand(dependencies, {
      type: "save-grid-preferences",
      preferences: createDefaultGridPreferences(SCOPE),
    });
    const reset = await handleGridPreferencesCommand(dependencies, { type: "reset-grid-preferences", scope: SCOPE });

    expect(loaded).toBeNull();
    expect(saved).toEqual({ ok: false, error: "store-failed" });
    expect(reset).toEqual({ ok: false, error: "store-failed" });
    expect(dependencies.warnings.list()).toHaveLength(3);
  });
});
