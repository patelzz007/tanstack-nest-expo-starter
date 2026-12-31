import { createSelectionScope } from "@repo/ui-kit-logic";
import { describe, expect, it } from "vite-plus/test";

import { selectionScopeModel as model, UNBOUND_QUERY_KEY } from "../selection-model";

describe("selectionScopeModel", () => {
  it("picks and unpicks rows by id, without repeats", () => {
    const picked = model.setRows(createSelectionScope("q"), ["a", "b", "a"], true);
    expect(picked).toEqual({ kind: "explicit", queryKey: "q", ids: new Set(["a", "b"]) });
    expect(model.isSelected(picked, "a")).toBe(true);
    expect(model.isSelected(picked, "c")).toBe(false);
    expect(model.setRows(picked, ["a"], false)).toEqual({ kind: "explicit", queryKey: "q", ids: new Set(["b"]) });
    expect(model.count(picked)).toBe(2);
  });

  it("selects everything matching, floored at the rows already known, and excludes on unpick", () => {
    const picked = model.setRows(createSelectionScope("q"), ["a", "b", "c"], true);
    const all = model.selectAllMatching(picked, { queryKey: "q", total: 2, loadedRowCount: 1 });
    expect(all).toEqual({ kind: "all-matching", queryKey: "q", excluded: new Set(), total: 3 });
    const fewer = model.setRows(all, ["b"], false);
    expect(model.isSelected(fewer, "b")).toBe(false);
    expect(model.isSelected(fewer, "z")).toBe(true);
    expect(model.count(fewer)).toBe(2);
    expect(model.setRows(fewer, ["b"], true)).toEqual(all);
    const unknown = model.selectAllMatching(createSelectionScope("q"), { queryKey: "q", total: null, loadedRowCount: 5 });
    expect(model.count(unknown)).toBeNull();
  });

  it("selects everything matching a new query from scratch, without the old query's picks", () => {
    const picked = model.setRows(createSelectionScope("q"), ["a", "b", "c"], true);
    expect(model.selectAllMatching(picked, { queryKey: "q2", total: 1, loadedRowCount: 0 })).toEqual({
      kind: "all-matching",
      queryKey: "q2",
      excluded: new Set(),
      total: 1,
    });
  });

  it("clears for the same query, and reconciles a new query or total", () => {
    const all = model.selectAllMatching(createSelectionScope("q"), { queryKey: "q", total: 10, loadedRowCount: 2 });
    expect(model.clear()).toEqual(createSelectionScope(UNBOUND_QUERY_KEY));
    expect(model.reconcile(all, "other", 10)).toEqual(createSelectionScope("other"));
    expect(model.reconcile(all, "q", 10)).toBe(all);
    expect(model.reconcile(all, "q", 12)).toEqual({ ...all, total: 12 });
    const picked = model.setRows(createSelectionScope("q"), ["a"], true);
    expect(model.reconcile(picked, "q", 1)).toBe(picked);
    expect(model.reconcile(picked, "other", 1)).toEqual(createSelectionScope("other"));
  });

  it("binds a selection made before the query was known, keeping its picks, and floors everything matching at them", () => {
    const early = model.setRows(model.clear(), ["a", "b"], true);
    expect(model.reconcile(early, "q", 5)).toBe(early);
    expect(model.selectAllMatching(early, { queryKey: "q", total: 1, loadedRowCount: 0 })).toEqual({
      kind: "all-matching",
      queryKey: "q",
      excluded: new Set(),
      total: 2,
    });
    const all = model.selectAllMatching(model.clear(), { queryKey: "q", total: 3, loadedRowCount: 0 });
    expect(model.reconcile({ ...all, queryKey: UNBOUND_QUERY_KEY }, "q", 3)).toEqual({ ...all, queryKey: UNBOUND_QUERY_KEY });
    expect(model.reconcile(model.setRows(all, ["x"], false), "other", 3)).toEqual(createSelectionScope("other"));
  });

  it("plans a bulk action by ids, or by query with a count to confirm, and nothing for an empty selection", () => {
    const query = { filter: null, search: "milk" };
    expect(model.plan(createSelectionScope("q"), query)).toBeNull();
    expect(model.plan(model.setRows(createSelectionScope("q"), ["a"], true), query)).toEqual({
      target: { kind: "rows", rowIds: ["a"] },
      confirmation: null,
    });
    const all = model.setRows(
      model.selectAllMatching(createSelectionScope("q"), { queryKey: "q", total: 5, loadedRowCount: 0 }),
      ["x"],
      false,
    );
    expect(model.plan(all, query)).toEqual({
      target: { kind: "all-matching", queryKey: "q", excludedRowIds: ["x"], count: 4, filter: null, search: "milk" },
      confirmation: { queryKey: "q", count: 4 },
    });
  });
});
