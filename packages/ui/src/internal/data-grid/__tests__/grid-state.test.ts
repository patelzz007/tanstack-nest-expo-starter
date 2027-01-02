import type { GridPagination } from "@repo/contracts";
import { createMemoryGridWarnings, gridWarning, createSelectionScope } from "@repo/ui-kit-logic";
import { describe, expect, it } from "vite-plus/test";

import { selectionScopeModel as model } from "../features/selection/selection-model";
import {
  createInitialGridState,
  GRID_DENSITIES,
  GRID_SLICE_KEYS,
  gridPaginationFrom,
  gridRowSelectionFrom,
  tanstackPaginationOf,
  tanstackRowSelectionOf,
} from "../grid-state";
import { onceGridWarnings } from "../once-warnings";

describe("the grid's state slices", () => {
  it("start empty, on the first page of ten, at the default density, with nothing selected", () => {
    const state = createInitialGridState();
    expect(Object.keys(state).toSorted()).toEqual([...GRID_SLICE_KEYS].toSorted());
    expect(state.pagination).toEqual({ kind: "offset", pageIndex: 0, pageSize: 10 });
    expect(state.density).toBe("default");
    expect(state.rowSelection).toEqual(createSelectionScope(""));
    expect(state.columnPinning).toEqual({ start: [], end: [] });
    expect(createInitialGridState({ density: "compact" }).density).toBe("compact");
    expect(GRID_DENSITIES).toEqual(["compact", "default", "spacious"]);
  });

  it("map offset and cursor pages to TanStack's page state and back", () => {
    expect(tanstackPaginationOf({ kind: "offset", pageIndex: 2, pageSize: 5 })).toEqual({ pageIndex: 2, pageSize: 5 });
    expect(tanstackPaginationOf({ kind: "cursor", cursor: "x", pageSize: 5 })).toEqual({ pageIndex: 0, pageSize: 5 });
    expect(gridPaginationFrom({ kind: "offset", pageIndex: 0, pageSize: 5 }, { pageIndex: 3, pageSize: 5 })).toEqual({
      kind: "offset",
      pageIndex: 3,
      pageSize: 5,
    });
    const cursor: GridPagination = { kind: "cursor", cursor: "x", pageSize: 5 };
    expect(gridPaginationFrom(cursor, { pageIndex: 4, pageSize: 5 })).toBe(cursor);
    expect(gridPaginationFrom(cursor, { pageIndex: 0, pageSize: 20 })).toEqual({ kind: "cursor", cursor: null, pageSize: 20 });
  });

  it("map the selection to TanStack's ticks of the loaded rows and back, keeping rows that are not loaded", () => {
    const picked = model.setRows(createSelectionScope(""), ["a", "off-page"], true);
    expect(tanstackRowSelectionOf(model, picked, ["a", "b"])).toEqual({ a: true, "off-page": true });
    const all = model.selectAllMatching(createSelectionScope(""), { queryKey: "q", total: 9, loadedRowCount: 2 });
    expect(tanstackRowSelectionOf(model, model.setRows(all, ["b"], false), ["a", "b"])).toEqual({ a: true });
    expect(gridRowSelectionFrom(model, picked, ["a", "b"], { b: true, "off-page": true })).toEqual({
      kind: "explicit",
      queryKey: "",
      ids: new Set(["off-page", "b"]),
    });
    expect(gridRowSelectionFrom(model, all, ["a", "b"], { a: true })).toEqual({ ...all, excluded: new Set(["b"]) });
  });

  it("keep a row id such as __proto__ an ordinary key", () => {
    const picked = model.setRows(createSelectionScope(""), ["__proto__"], true);
    const ticks = tanstackRowSelectionOf(model, picked, []);
    expect(Object.keys(ticks)).toEqual(["__proto__"]);
  });
});

describe("onceGridWarnings", () => {
  it("passes each code, subject and message once", () => {
    const memory = createMemoryGridWarnings();
    const once = onceGridWarnings(memory);
    once.warn(gridWarning("invalid-option", "a", "first"));
    once.warn(gridWarning("invalid-option", "a", "first"));
    once.warn(gridWarning("invalid-option", "a", "another problem"));
    once.warn(gridWarning("invalid-option", "b", "other subject"));
    expect(memory.list().map((warning) => warning.message)).toEqual(["first", "another problem", "other subject"]);
  });
});
