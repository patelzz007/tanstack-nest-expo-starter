import * as fc from "fast-check";
import { describe, expect, it } from "vite-plus/test";

import { preferencesArbitrary } from "../../../../test/data-grid/preferences-arbitraries";
import { createDefaultGridPreferences, type GridPreferences } from "../preferences-document";
import { reconcileGridPreferences } from "../preferences-reconcile";
import {
  applySavedView,
  applySavedViewCommand,
  createEmptySavedViewCollection,
  findDefaultSavedView,
  findSavedView,
  listSavedViews,
  SAVED_VIEW_MAX_NAME_LENGTH,
  SAVED_VIEWS_MAX_VIEWS,
  SavedViewCollectionSchema,
  snapshotFromPreferences,
  type SavedViewCollection,
  type SavedViewCommand,
  type SavedViewSnapshot,
} from "../saved-views";

const DEFAULTS = createDefaultGridPreferences({ gridId: "users" });
const EMPTY = createEmptySavedViewCollection({ gridId: "users" });
const SNAPSHOT: SavedViewSnapshot = snapshotFromPreferences({
  ...DEFAULTS,
  sorting: [{ columnId: "name", direction: "asc", nulls: null }],
  filters: [{ columnId: "role", value: ["admin"] }],
  globalSearch: "ann",
  density: "compact",
  grouping: ["role"],
});

/** Applies commands in turn, each with the next id (`v1`, `v2`, …) and time, and fails the test on a refusal. */
function run(collection: SavedViewCollection, ...commands: SavedViewCommand[]): SavedViewCollection {
  return commands.reduce((current, command, index) => {
    const result = applySavedViewCommand(current, command, { now: 1000 + index, newViewId: `v${current.views.length + 1}` });
    if (!result.ok) {
      throw new Error(`${command.type} was refused: ${result.error}`);
    }
    return result.collection;
  }, collection);
}

const TWO = run(
  EMPTY,
  { type: "create-saved-view", name: "Admins", snapshot: SNAPSHOT },
  { type: "create-saved-view", name: "Everyone", snapshot: snapshotFromPreferences(DEFAULTS) },
);

describe("applySavedViewCommand: create", () => {
  it("adds a named view with the snapshot, its id and the time", () => {
    const result = applySavedViewCommand(
      EMPTY,
      { type: "create-saved-view", name: "  Admins ", snapshot: SNAPSHOT },
      { now: 5, newViewId: "a" },
    );

    expect(result).toEqual({
      ok: true,
      viewId: "a",
      collection: { ...EMPTY, views: [{ id: "a", name: "Admins", snapshot: SNAPSHOT, createdAt: 5, updatedAt: 5 }] },
    });
  });

  it.each([
    ["name-empty", "   "],
    ["name-too-long", "x".repeat(SAVED_VIEW_MAX_NAME_LENGTH + 1)],
    ["name-taken", " admins "],
  ])("refuses with %s for the name %j", (error, name) => {
    expect(
      applySavedViewCommand(TWO, { type: "create-saved-view", name, snapshot: SNAPSHOT }, { now: 1, newViewId: "x" }),
    ).toEqual({
      ok: false,
      error,
    });
  });

  it("refuses a snapshot that breaks its schema", () => {
    const broken = { ...SNAPSHOT, grouping: ["role", "role"] };

    expect(
      applySavedViewCommand(EMPTY, { type: "create-saved-view", name: "A", snapshot: broken }, { now: 1, newViewId: "x" }),
    ).toEqual({
      ok: false,
      error: "invalid-snapshot",
    });
  });

  it("refuses a view past the limit", () => {
    const full = run(
      EMPTY,
      ...Array.from({ length: SAVED_VIEWS_MAX_VIEWS }, (_, index): SavedViewCommand => ({
        type: "create-saved-view",
        name: `View ${index}`,
        snapshot: SNAPSHOT,
      })),
    );

    expect(
      applySavedViewCommand(
        full,
        { type: "create-saved-view", name: "One more", snapshot: SNAPSHOT },
        { now: 1, newViewId: "x" },
      ),
    ).toEqual({
      ok: false,
      error: "limit-reached",
    });
  });
});

describe("applySavedViewCommand: rename, update and duplicate", () => {
  it("renames a view and keeps its snapshot, even to another case of its own name", () => {
    const renamed = run(
      TWO,
      { type: "rename-saved-view", viewId: "v1", name: "Staff" },
      { type: "rename-saved-view", viewId: "v1", name: "STAFF" },
    );

    expect(findSavedView(renamed, "v1")).toEqual({
      id: "v1",
      name: "STAFF",
      snapshot: SNAPSHOT,
      createdAt: 1000,
      updatedAt: 1001,
    });
  });

  it("refuses to rename to another view's name, to a blank name, or a view that does not exist", () => {
    const context = { now: 1, newViewId: "x" };

    expect(applySavedViewCommand(TWO, { type: "rename-saved-view", viewId: "v1", name: "everyone" }, context)).toEqual({
      ok: false,
      error: "name-taken",
    });
    expect(applySavedViewCommand(TWO, { type: "rename-saved-view", viewId: "v1", name: "" }, context)).toEqual({
      ok: false,
      error: "name-empty",
    });
    expect(applySavedViewCommand(TWO, { type: "rename-saved-view", viewId: "nope", name: "Fine" }, context)).toEqual({
      ok: false,
      error: "not-found",
    });
  });

  it("replaces what a view restores, and refuses an invalid snapshot or a missing view", () => {
    const context = { now: 9, newViewId: "x" };
    const next = snapshotFromPreferences({ ...DEFAULTS, globalSearch: "bob" });
    const updated = applySavedViewCommand(TWO, { type: "update-saved-view", viewId: "v1", snapshot: next }, context);

    expect(updated.ok && findSavedView(updated.collection, "v1")).toMatchObject({
      snapshot: next,
      createdAt: 1000,
      updatedAt: 9,
    });
    expect(applySavedViewCommand(TWO, { type: "update-saved-view", viewId: "nope", snapshot: next }, context)).toEqual({
      ok: false,
      error: "not-found",
    });
    expect(
      applySavedViewCommand(
        TWO,
        { type: "update-saved-view", viewId: "v1", snapshot: { ...next, grouping: ["a", "a"] } },
        context,
      ),
    ).toEqual({ ok: false, error: "invalid-snapshot" });
  });

  it("duplicates a view under the caller's name, with a new id", () => {
    const result = applySavedViewCommand(
      TWO,
      { type: "duplicate-saved-view", viewId: "v1", name: "Admins (copy)" },
      { now: 7, newViewId: "v3" },
    );

    expect(result.ok && result.viewId).toBe("v3");
    expect(result.ok && findSavedView(result.collection, "v3")).toEqual({
      id: "v3",
      name: "Admins (copy)",
      snapshot: SNAPSHOT,
      createdAt: 7,
      updatedAt: 7,
    });
  });

  it("refuses to duplicate a missing view, or under a name in use", () => {
    const context = { now: 1, newViewId: "x" };

    expect(applySavedViewCommand(TWO, { type: "duplicate-saved-view", viewId: "nope", name: "A" }, context)).toEqual({
      ok: false,
      error: "not-found",
    });
    expect(applySavedViewCommand(TWO, { type: "duplicate-saved-view", viewId: "v1", name: "Admins" }, context)).toEqual({
      ok: false,
      error: "name-taken",
    });
  });
});

describe("applySavedViewCommand: default and delete", () => {
  it("sets and clears the default view", () => {
    const withDefault = run(TWO, { type: "set-default-saved-view", viewId: "v2" });

    expect(findDefaultSavedView(withDefault)?.name).toBe("Everyone");
    expect(findDefaultSavedView(run(withDefault, { type: "set-default-saved-view", viewId: null }))).toBeNull();
    expect(applySavedViewCommand(TWO, { type: "set-default-saved-view", viewId: "nope" }, { now: 1, newViewId: "x" })).toEqual({
      ok: false,
      error: "not-found",
    });
  });

  it("deletes a view, and the default with it", () => {
    const deleted = run(TWO, { type: "set-default-saved-view", viewId: "v1" }, { type: "delete-saved-view", viewId: "v1" });

    expect(deleted.views.map((view) => view.id)).toEqual(["v2"]);
    expect(deleted.defaultViewId).toBeNull();
    expect(
      run(TWO, { type: "set-default-saved-view", viewId: "v2" }, { type: "delete-saved-view", viewId: "v1" }).defaultViewId,
    ).toBe("v2");
    expect(applySavedViewCommand(TWO, { type: "delete-saved-view", viewId: "nope" }, { now: 1, newViewId: "x" })).toEqual({
      ok: false,
      error: "not-found",
    });
  });
});

describe("the saved views' queries", () => {
  it("lists the views oldest first, marking the default", () => {
    expect(listSavedViews(run(TWO, { type: "set-default-saved-view", viewId: "v2" }))).toEqual([
      { id: "v1", name: "Admins", isDefault: false, createdAt: 1000, updatedAt: 1000 },
      { id: "v2", name: "Everyone", isDefault: true, createdAt: 1001, updatedAt: 1001 },
    ]);
  });

  it("finds nothing for a missing id, and no default when none is set", () => {
    expect(findSavedView(TWO, "nope")).toBeNull();
    expect(findDefaultSavedView(TWO)).toBeNull();
  });
});

describe("SavedViewCollectionSchema", () => {
  it.each([
    ["two views with one id", { ...TWO, views: TWO.views.map((view) => ({ ...view, id: "same" })) }],
    ["two views with one name", { ...TWO, views: TWO.views.map((view) => ({ ...view, name: "Same" })) }],
    ["a default that does not exist", { ...TWO, defaultViewId: "nope" }],
  ])("refuses %s", (_name, collection) => {
    expect(SavedViewCollectionSchema.safeParse(collection).success).toBe(false);
  });

  it("accepts every collection the commands build", () => {
    expect(SavedViewCollectionSchema.safeParse(run(TWO, { type: "set-default-saved-view", viewId: "v1" })).success).toBe(true);
  });
});

describe("applySavedView", () => {
  it("restores the view's query, layout and grouping, and names the view", () => {
    const current: GridPreferences = { ...DEFAULTS, pageSize: 50, pivot: { version: 1, config: {} } };
    const view = findSavedView(TWO, "v1");

    expect(view && applySavedView(current, view)).toEqual({
      ...current,
      viewId: "v1",
      sorting: [{ columnId: "name", direction: "asc", nulls: null }],
      filters: [{ columnId: "role", value: ["admin"] }],
      globalSearch: "ann",
      density: "compact",
      grouping: ["role"],
    });
  });

  it("reconciles a view that names a removed column, warning instead of crashing", () => {
    const view = findSavedView(TWO, "v1");
    const applied = view && reconcileGridPreferences(applySavedView(DEFAULTS, view), ["name", "email"]);

    expect(applied?.preferences.grouping).toEqual([]);
    expect(applied?.preferences.filters).toEqual([]);
    expect(applied?.warnings.map((warning) => warning.code)).toEqual(["unknown-saved-column", "orphan-saved-filter"]);
  });

  it("gives back the preferences a snapshot was taken from, for every document", () => {
    fc.assert(
      fc.property(preferencesArbitrary, (preferences) => {
        const view = { id: "v", name: "V", snapshot: snapshotFromPreferences(preferences), createdAt: 0, updatedAt: 0 };

        expect(applySavedView(preferences, view)).toEqual({ ...preferences, viewId: "v" });
      }),
    );
  });
});
