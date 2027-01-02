import { GRID_FILTER_MAX_DEPTH, type GridFilterNode } from "@repo/contracts";
import { describe, expect, it } from "vite-plus/test";

import { createMemoryGridWarnings, type MemoryGridWarnings } from "../../adapters/grid-adapters";
import { createMemoryGridPreferencesStore } from "../../adapters/memory-preferences-store";
import type { GridPreferencesStore } from "../../ports/grid-ports";
import { createDefaultGridPreferences } from "../preferences-document";
import { PreferencesFilterValueJsonSchema } from "../preferences-json";
import { PREFERENCES_WARNING_CODES } from "../preferences-warnings";
import { createEmptySavedViewCollection, snapshotFromPreferences } from "../saved-views";
import { createSavedViewsService, savedViewsKey, type SavedViewsDependencies } from "../saved-views-use-cases";

const USERS = { gridId: "users" };
const SNAPSHOT = snapshotFromPreferences(createDefaultGridPreferences(USERS));

/** Dependencies over `store`, with a clock that ticks by one and ids `v1`, `v2`, … */
function dependenciesOver(
  store: GridPreferencesStore,
  warnings: MemoryGridWarnings = createMemoryGridWarnings(),
): SavedViewsDependencies {
  let time = 100;
  let id = 0;
  return {
    store,
    warnings,
    clock: { now: (): number => (time += 1) },
    ids: { next: (): string => `v${(id += 1)}` },
  };
}

/** A store whose reads or writes reject. */
function brokenStore(
  broken: "get" | "set",
  base: GridPreferencesStore = createMemoryGridPreferencesStore(),
): GridPreferencesStore {
  return {
    get: (key: string): Promise<string | null> => (broken === "get" ? Promise.reject(new Error("blocked")) : base.get(key)),
    set: (key: string, value: string): Promise<void> => (broken === "set" ? Promise.reject("full") : base.set(key, value)),
    remove: (key: string): Promise<void> => base.remove(key),
  };
}

describe("savedViewsKey", () => {
  it("sits beside the key of the preferences", () => {
    expect(savedViewsKey(USERS)).toBe("users#saved-views");
    expect(savedViewsKey({ gridId: "users", userId: "u-1" })).toBe("users#user=u-1#saved-views");
  });
});

describe("createSavedViewsService", () => {
  it("lists no views before any is saved", async () => {
    const service = createSavedViewsService(dependenciesOver(createMemoryGridPreferencesStore()), USERS);

    await expect(service.list()).resolves.toEqual([]);
    await expect(service.getDefault()).resolves.toBeNull();
  });

  it("creates, renames, duplicates, sets the default and deletes, and keeps them in the store", async () => {
    const store = createMemoryGridPreferencesStore();
    const service = createSavedViewsService(dependenciesOver(store), USERS);

    await expect(service.execute({ type: "create-saved-view", name: "Mine", snapshot: SNAPSHOT })).resolves.toEqual({
      ok: true,
      viewId: "v1",
    });
    await service.execute({ type: "rename-saved-view", viewId: "v1", name: "Ours" });
    await service.execute({ type: "duplicate-saved-view", viewId: "v1", name: "Ours, again" });
    await service.execute({ type: "set-default-saved-view", viewId: "v3" });
    await service.execute({ type: "delete-saved-view", viewId: "v1" });

    await expect(service.list()).resolves.toEqual([
      { id: "v3", name: "Ours, again", isDefault: true, createdAt: 103, updatedAt: 103 },
    ]);
    await expect(service.get("v3")).resolves.toMatchObject({ snapshot: SNAPSHOT });
    await expect(service.getDefault()).resolves.toMatchObject({ id: "v3" });
    // Another service over the same store, as after a reload, reads the same views.
    await expect(createSavedViewsService(dependenciesOver(store), USERS).list()).resolves.toHaveLength(1);
  });

  it("runs commands one after another, so quick commands lose nothing", async () => {
    const service = createSavedViewsService(dependenciesOver(createMemoryGridPreferencesStore()), USERS);

    const results = await Promise.all([
      service.execute({ type: "create-saved-view", name: "A", snapshot: SNAPSHOT }),
      service.execute({ type: "create-saved-view", name: "B", snapshot: SNAPSHOT }),
      service.list(),
    ]);

    expect(results.at(2)).toHaveLength(2);
  });

  it("returns the domain's refusal and saves nothing", async () => {
    const store = createMemoryGridPreferencesStore();
    const service = createSavedViewsService(dependenciesOver(store), USERS);

    await expect(service.execute({ type: "delete-saved-view", viewId: "nope" })).resolves.toEqual({
      ok: false,
      error: "not-found",
    });
    await expect(store.get(savedViewsKey(USERS))).resolves.toBeNull();
  });

  it.each([
    ["corrupted JSON", "{", "is not JSON"],
    ["a value that is not ours", "[1]", "is not a preferences document"],
    ["an invalid collection", '{"version":1,"gridId":"users"}', "not valid"],
    ["an object with no version", "{}", "not valid"],
    ["another grid's views", JSON.stringify(createEmptySavedViewCollection({ gridId: "orders" })), "another grid"],
  ])("discards %s with a warning, and starts over when a view is saved", async (_name, text, because) => {
    const store = createMemoryGridPreferencesStore([[savedViewsKey(USERS), text]]);
    const warnings = createMemoryGridWarnings();
    const service = createSavedViewsService(dependenciesOver(store, warnings), USERS);

    await expect(service.list()).resolves.toEqual([]);
    expect(warnings.list().map((warning) => warning.code)).toEqual([PREFERENCES_WARNING_CODES.viewsDiscarded]);
    expect(warnings.list().at(0)?.message).toContain(because);
    await expect(service.execute({ type: "create-saved-view", name: "A", snapshot: SNAPSHOT })).resolves.toEqual({
      ok: true,
      viewId: "v1",
    });
  });

  it("never overwrites views a newer grid wrote", async () => {
    const newer = '{"version":2,"gridId":"users","views":"elsewhere"}';
    const store = createMemoryGridPreferencesStore([[savedViewsKey(USERS), newer]]);
    const warnings = createMemoryGridWarnings();
    const service = createSavedViewsService(dependenciesOver(store, warnings), USERS);

    await expect(service.execute({ type: "create-saved-view", name: "A", snapshot: SNAPSHOT })).resolves.toEqual({
      ok: false,
      error: "unsupported-version",
    });
    await expect(store.get(savedViewsKey(USERS))).resolves.toBe(newer);
    expect(warnings.list().at(0)?.message).toContain("newer version");
  });

  it("lists nothing and changes nothing when the store cannot be read", async () => {
    const warnings = createMemoryGridWarnings();
    const service = createSavedViewsService(dependenciesOver(brokenStore("get"), warnings), USERS);

    await expect(service.list()).resolves.toEqual([]);
    await expect(service.execute({ type: "create-saved-view", name: "A", snapshot: SNAPSHOT })).resolves.toEqual({
      ok: false,
      error: "store-failed",
    });
    expect(warnings.list().map((warning) => warning.code)).toEqual([
      PREFERENCES_WARNING_CODES.storeFailed,
      PREFERENCES_WARNING_CODES.storeFailed,
    ]);
  });

  it("reports a store that refuses to save, with a warning", async () => {
    const warnings = createMemoryGridWarnings();
    const service = createSavedViewsService(dependenciesOver(brokenStore("set"), warnings), USERS);

    await expect(service.execute({ type: "create-saved-view", name: "A", snapshot: SNAPSHOT })).resolves.toEqual({
      ok: false,
      error: "store-failed",
    });
    expect(warnings.list().at(0)?.message).toContain("could not write");
  });
});

describe("a saved view with the filter builder's deepest tree", () => {
  it("is read back after a reload, so a deep filter never discards the views", async () => {
    // The deepest tree the contract allows: four groups, a set condition at the bottom.
    let tree: GridFilterNode = { kind: "condition", field: "status", operator: "in", values: ["open", "done"] };
    for (let level = 0; level < GRID_FILTER_MAX_DEPTH; level += 1) {
      tree = { kind: "group", combinator: level % 2 === 0 ? "or" : "and", children: [tree] };
    }
    const snapshot = {
      ...SNAPSHOT,
      query: { ...SNAPSHOT.query, filters: [{ columnId: "__filter", value: PreferencesFilterValueJsonSchema.parse(tree) }] },
    };
    const store = createMemoryGridPreferencesStore();
    const warnings = createMemoryGridWarnings();
    await createSavedViewsService(dependenciesOver(store, warnings), USERS).execute({
      type: "create-saved-view",
      name: "Deep",
      snapshot,
    });

    const reloaded = createSavedViewsService(dependenciesOver(store, warnings), USERS);
    await expect(reloaded.get("v1")).resolves.toMatchObject({ snapshot });
    expect(warnings.list()).toEqual([]);
  });
});
