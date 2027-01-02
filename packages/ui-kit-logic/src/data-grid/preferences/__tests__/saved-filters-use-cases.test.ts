import { GRID_FILTER_MAX_DEPTH, type GridFilterGroup, type GridFilterNode } from "@repo/contracts";
import { describe, expect, it } from "vite-plus/test";

import { createMemoryGridWarnings, type MemoryGridWarnings } from "../../adapters/grid-adapters";
import { createMemoryGridPreferencesStore } from "../../adapters/memory-preferences-store";
import type { GridPreferencesStore } from "../../ports/grid-ports";
import { PREFERENCES_WARNING_CODES, type PreferencesDiscardReason } from "../preferences-warnings";
import { createEmptySavedFilterCollection, SAVED_FILTERS_VERSION } from "../saved-filters";
import {
  createSavedFiltersService,
  savedFiltersDiscardedWarning,
  savedFiltersKey,
  type SavedFiltersDependencies,
  type SavedFiltersService,
} from "../saved-filters-use-cases";

const DEALS = { gridId: "deals" };
const open: GridFilterGroup = {
  kind: "group",
  combinator: "and",
  children: [{ kind: "condition", field: "done", operator: "eq", value: false }],
};

/** Dependencies over `store`, with a clock that ticks by one and ids `f1`, `f2`, … */
function dependenciesOver(
  store: GridPreferencesStore,
  warnings: MemoryGridWarnings = createMemoryGridWarnings(),
): SavedFiltersDependencies {
  let time = 100;
  let id = 0;
  return { store, warnings, clock: { now: (): number => (time += 1) }, ids: { next: (): string => `f${(id += 1)}` } };
}

/** A store whose reads or writes reject. */
function brokenStore(broken: "get" | "set"): GridPreferencesStore {
  const base = createMemoryGridPreferencesStore();
  return {
    get: (key: string): Promise<string | null> => (broken === "get" ? Promise.reject(new Error("blocked")) : base.get(key)),
    set: (key: string, value: string): Promise<void> => (broken === "set" ? Promise.reject("full") : base.set(key, value)),
    remove: (key: string): Promise<void> => base.remove(key),
  };
}

/** A service over a store that already holds `text` under the saved filters' key. */
function serviceHolding(text: string, warnings: MemoryGridWarnings): SavedFiltersService {
  const store = createMemoryGridPreferencesStore(new Map([[savedFiltersKey(DEALS), text]]));
  return createSavedFiltersService(dependenciesOver(store, warnings), DEALS);
}

describe("savedFiltersKey", () => {
  it("sits beside the key of the preferences", () => {
    expect(savedFiltersKey(DEALS)).toBe("deals#saved-filters");
    expect(savedFiltersKey({ gridId: "deals", userId: "u-1" })).toBe("deals#user=u-1#saved-filters");
  });
});

describe("createSavedFiltersService", () => {
  it("saves, renames and deletes, keeping them in the store for the next service", async () => {
    const store = createMemoryGridPreferencesStore();
    const service = createSavedFiltersService(dependenciesOver(store), DEALS);
    await expect(service.list()).resolves.toEqual([]);
    await expect(service.execute({ type: "save-saved-filter", name: "Open", filter: open, search: "" })).resolves.toEqual({
      ok: true,
      filterId: "f1",
    });
    await service.execute({ type: "save-saved-filter", name: "Milk", filter: null, search: "milk" });
    await service.execute({ type: "rename-saved-filter", filterId: "f1", name: "Still open" });
    await service.execute({ type: "delete-saved-filter", filterId: "f2" });
    const reloaded = createSavedFiltersService(dependenciesOver(store), DEALS);
    await expect(reloaded.list()).resolves.toMatchObject([{ id: "f1", name: "Still open", filter: open }]);
  });

  it("passes a domain refusal on, with the filter that already matches", async () => {
    const service = createSavedFiltersService(dependenciesOver(createMemoryGridPreferencesStore()), DEALS);
    await service.execute({ type: "save-saved-filter", name: "Open", filter: open, search: "" });
    await expect(service.execute({ type: "save-saved-filter", name: "Again", filter: open, search: "" })).resolves.toEqual({
      ok: false,
      error: "already-saved",
      existingId: "f1",
    });
  });

  it("warns and starts empty for corrupted, unrecognised, invalid or another grid's filters, and overwrites them", async () => {
    const cases: readonly [string, PreferencesDiscardReason][] = [
      ["{", "corrupted-json"],
      ["[1]", "unrecognised"],
      ["{}", "invalid"],
      [JSON.stringify({ version: 1, gridId: "deals" }), "invalid"],
      [JSON.stringify(createEmptySavedFilterCollection({ gridId: "other" })), "other-grid"],
    ];
    for (const [text, reason] of cases) {
      const warnings = createMemoryGridWarnings();
      const service = serviceHolding(text, warnings);
      await expect(service.list()).resolves.toEqual([]);
      expect(warnings.list()).toEqual([savedFiltersDiscardedWarning("deals", reason)]);
      await expect(service.execute({ type: "save-saved-filter", name: "Open", filter: open, search: "" })).resolves.toMatchObject(
        {
          ok: true,
        },
      );
    }
  });

  it("never overwrites filters a newer grid wrote", async () => {
    const warnings = createMemoryGridWarnings();
    const service = serviceHolding(JSON.stringify({ version: SAVED_FILTERS_VERSION + 1 }), warnings);
    await expect(service.list()).resolves.toEqual([]);
    await expect(service.execute({ type: "delete-saved-filter", filterId: "f1" })).resolves.toEqual({
      ok: false,
      error: "unsupported-version",
    });
    expect(warnings.list().map((warning) => warning.code)).toContain(PREFERENCES_WARNING_CODES.discarded);
  });

  it("reports a store that cannot read or write, with a warning, and never rejects", async () => {
    const readWarnings = createMemoryGridWarnings();
    const unreadable = createSavedFiltersService(dependenciesOver(brokenStore("get"), readWarnings), DEALS);
    await expect(unreadable.list()).resolves.toEqual([]);
    await expect(unreadable.execute({ type: "save-saved-filter", name: "Open", filter: open, search: "" })).resolves.toEqual({
      ok: false,
      error: "store-failed",
    });
    expect(readWarnings.list().at(0)?.code).toBe(PREFERENCES_WARNING_CODES.storeFailed);
    const writeWarnings = createMemoryGridWarnings();
    const unwritable = createSavedFiltersService(dependenciesOver(brokenStore("set"), writeWarnings), DEALS);
    await expect(unwritable.execute({ type: "save-saved-filter", name: "Open", filter: open, search: "" })).resolves.toEqual({
      ok: false,
      error: "store-failed",
    });
    expect(writeWarnings.list().at(0)?.message).toContain("full");
  });

  it("runs commands one after another, so quick commands lose nothing", async () => {
    const service = createSavedFiltersService(dependenciesOver(createMemoryGridPreferencesStore()), DEALS);
    await Promise.all([
      service.execute({ type: "save-saved-filter", name: "A", filter: null, search: "a" }),
      service.execute({ type: "save-saved-filter", name: "B", filter: null, search: "b" }),
    ]);
    await expect(service.list()).resolves.toHaveLength(2);
  });
});

describe("a saved filter with the deepest tree", () => {
  it("is read back after a reload, so a deep filter never discards the others", async () => {
    let tree: GridFilterGroup = {
      kind: "group",
      combinator: "and",
      children: [{ kind: "condition", field: "status", operator: "in", values: ["open"] }],
    };
    for (let level = 1; level < GRID_FILTER_MAX_DEPTH; level += 1) {
      const done = { kind: "condition", field: "done", operator: "eq", value: level % 2 === 0 } satisfies GridFilterNode;
      tree = { kind: "group", combinator: level % 2 === 0 ? "and" : "or", children: [tree, done] };
    }
    const store = createMemoryGridPreferencesStore();
    const warnings = createMemoryGridWarnings();
    await createSavedFiltersService(dependenciesOver(store, warnings), DEALS).execute({
      type: "save-saved-filter",
      name: "Deep",
      filter: tree,
      search: "",
    });
    await expect(createSavedFiltersService(dependenciesOver(store, warnings), DEALS).list()).resolves.toMatchObject([
      { name: "Deep" },
    ]);
    expect(warnings.list()).toEqual([]);
  });
});
