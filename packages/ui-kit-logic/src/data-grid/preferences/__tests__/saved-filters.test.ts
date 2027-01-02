import type { GridFilterGroup } from "@repo/contracts";
import * as fc from "fast-check";
import { describe, expect, it } from "vite-plus/test";

import { sampleGroupArbitrary } from "../../../../test/data-grid/grid-fixtures";
import { isSameGridNamedFilter } from "../../filtering/grid-named-filter";
import {
  applySavedFilterCommand,
  createEmptySavedFilterCollection,
  findSavedFilter,
  listSavedFilters,
  SAVED_FILTERS_MAX_FILTERS,
  SavedFilterCollectionSchema,
  type SavedFilterCollection,
  type SavedFilterCommand,
  type SavedFilterTransition,
} from "../saved-filters";

const open: GridFilterGroup = {
  kind: "group",
  combinator: "and",
  children: [{ kind: "condition", field: "done", operator: "eq", value: false }],
};
const big: GridFilterGroup = {
  kind: "group",
  combinator: "and",
  children: [{ kind: "condition", field: "revenue", operator: "gte", value: 100 }],
};
const EMPTY = createEmptySavedFilterCollection({ gridId: "deals" });

/** Applies commands in turn, each with the next id and time, and gives the last transition. */
function run(collection: SavedFilterCollection, ...commands: readonly SavedFilterCommand[]): SavedFilterTransition {
  let current = collection;
  let last: SavedFilterTransition = { ok: true, collection, filterId: "" };
  commands.forEach((command, position) => {
    last = applySavedFilterCommand(current, command, { now: 10 + position, newFilterId: `f${String(position + 1)}` });
    if (last.ok) current = last.collection;
  });
  return last;
}

/** The collection after commands that must all succeed. */
function after(...commands: readonly SavedFilterCommand[]): SavedFilterCollection {
  const result = run(EMPTY, ...commands);
  if (!result.ok) throw new Error(`refused: ${result.error}`);
  return result.collection;
}

const saveOpen: SavedFilterCommand = { type: "save-saved-filter", name: " Open ", filter: open, search: "" };

describe("applySavedFilterCommand", () => {
  it("saves a named filter, trimmed and simplified, with its id and times", () => {
    const collection = after(saveOpen);
    expect(listSavedFilters(collection)).toEqual([
      { id: "f1", name: "Open", filter: open, search: "", createdAt: 10, updatedAt: 10 },
    ]);
    expect(findSavedFilter(collection, "f1")?.name).toBe("Open");
    expect(findSavedFilter(collection, "nope")).toBeNull();
    expect(createEmptySavedFilterCollection({ gridId: "deals", userId: "u1" }).userId).toBe("u1");
  });

  it("refuses a blank, a too long or a taken name, and a filter that is already saved under another name", () => {
    const one = after(saveOpen);
    expect(run(one, { ...saveOpen, name: "  " })).toEqual({ ok: false, error: "name-empty" });
    expect(run(one, { ...saveOpen, name: "x".repeat(81) })).toEqual({ ok: false, error: "name-too-long" });
    expect(run(one, { ...saveOpen, name: "OPEN", filter: big })).toEqual({ ok: false, error: "name-taken" });
    expect(run(one, { ...saveOpen, name: "Again" })).toEqual({ ok: false, error: "already-saved", existingId: "f1" });
  });

  it("refuses a filter the wire contract refuses, and more than the limit", () => {
    expect(run(EMPTY, { ...saveOpen, search: "x".repeat(10_000) })).toEqual({ ok: false, error: "invalid-filter" });
    const full: SavedFilterCollection = {
      ...EMPTY,
      filters: Array.from({ length: SAVED_FILTERS_MAX_FILTERS }, (_, position) => ({
        id: `f${String(position)}`,
        name: `Filter ${String(position)}`,
        filter: null,
        search: `term ${String(position)}`,
        createdAt: 1,
        updatedAt: 1,
      })),
    };
    expect(run(full, { ...saveOpen, name: "One more" })).toEqual({ ok: false, error: "limit-reached" });
  });

  it("renames, keeping its own name free to reuse in another case, and refuses a missing filter or a bad name", () => {
    const two = after(saveOpen, { type: "save-saved-filter", name: "Big", filter: big, search: "" });
    const renamed = run(two, { type: "rename-saved-filter", filterId: "f1", name: "open " });
    expect(renamed).toMatchObject({ ok: true, filterId: "f1" });
    expect(renamed.ok && findSavedFilter(renamed.collection, "f1")).toMatchObject({ name: "open", updatedAt: 10 });
    expect(run(two, { type: "rename-saved-filter", filterId: "f1", name: "big" })).toEqual({ ok: false, error: "name-taken" });
    expect(run(two, { type: "rename-saved-filter", filterId: "zz", name: "x" })).toEqual({ ok: false, error: "not-found" });
  });

  it("deletes, and refuses a missing filter", () => {
    const deleted = run(after(saveOpen), { type: "delete-saved-filter", filterId: "f1" });
    expect(deleted.ok && listSavedFilters(deleted.collection)).toEqual([]);
    expect(run(EMPTY, { type: "delete-saved-filter", filterId: "f1" })).toEqual({ ok: false, error: "not-found" });
  });
});

describe("SavedFilterCollectionSchema", () => {
  it("refuses two filters with one id or one name, whatever the case", () => {
    const entry = { id: "f1", name: "Open", filter: null, search: "a", createdAt: 1, updatedAt: 1 };
    expect(SavedFilterCollectionSchema.safeParse({ ...EMPTY, filters: [entry, { ...entry, name: "Other" }] }).success).toBe(
      false,
    );
    expect(
      SavedFilterCollectionSchema.safeParse({ ...EMPTY, filters: [entry, { ...entry, id: "f2", name: "OPEN" }] }).success,
    ).toBe(false);
    expect(SavedFilterCollectionSchema.safeParse({ ...EMPTY, filters: [entry] }).success).toBe(true);
  });
});

describe("saved filters, as properties", () => {
  it("keep what any valid filter means, and a collection they leave always parses", () => {
    fc.assert(
      fc.property(fc.option(sampleGroupArbitrary(4), { nil: null }), fc.string({ maxLength: 20 }), (filter, search) => {
        const saved = run(EMPTY, { type: "save-saved-filter", name: "Mine", filter, search });
        if (!saved.ok) return saved.error === "invalid-filter";
        const entry = findSavedFilter(saved.collection, saved.filterId);
        return (
          entry !== null &&
          isSameGridNamedFilter(entry, { name: "x", filter, search }) &&
          SavedFilterCollectionSchema.safeParse(JSON.parse(JSON.stringify(saved.collection))).success
        );
      }),
    );
  });
});
