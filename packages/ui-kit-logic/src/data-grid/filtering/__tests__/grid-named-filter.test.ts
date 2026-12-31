import type { GridFilterCondition, GridFilterGroup } from "@repo/contracts";
import { describe, expect, it } from "vite-plus/test";

import {
  createGridNamedFilter,
  GRID_NAMED_FILTER_MAX_NAME,
  gridNamedFilterPreset,
  isSameGridNamedFilter,
  nameGridFilter,
} from "../../index";

const open: GridFilterCondition = { kind: "condition", field: "done", operator: "eq", value: false };
const nested: GridFilterGroup = {
  kind: "group",
  combinator: "and",
  children: [{ kind: "group", combinator: "and", children: [open] }],
};

describe("createGridNamedFilter", () => {
  it("trims the name and simplifies the filter", () => {
    expect(createGridNamedFilter({ name: "  Open  ", filter: nested, search: "" })).toEqual({
      ok: true,
      value: { name: "Open", filter: { kind: "group", combinator: "and", children: [open] }, search: "" },
    });
  });

  it("refuses a blank or long name, an invalid filter and extra keys, saying where", () => {
    const refused = createGridNamedFilter({ name: " ", filter: { kind: "group" }, search: "", sorting: [] });
    expect(refused.ok).toBe(false);
    expect(refused.ok ? [] : refused.error.issues.map((issue) => issue.path)).toEqual([
      "name",
      "filter.combinator",
      "filter.children",
      "",
    ]);
    expect(createGridNamedFilter({ name: "x".repeat(GRID_NAMED_FILTER_MAX_NAME + 1), filter: null, search: "" }).ok).toBe(false);
  });
});

describe("named filters", () => {
  it("names what a query matches, and compares by the rows matched, not the name", () => {
    const saved = nameGridFilter("Mine", { filter: nested, search: "Milk" });
    const other = nameGridFilter("Also mine", { filter: { kind: "group", combinator: "and", children: [open] }, search: "milk" });
    expect(saved.ok && other.ok && isSameGridNamedFilter(saved.value, other.value)).toBe(true);
    const different = nameGridFilter("Mine", { filter: null, search: "milk" });
    expect(saved.ok && different.ok && isSameGridNamedFilter(saved.value, different.value)).toBe(false);
  });

  it("becomes a preset the toolbar can apply", () => {
    const saved = nameGridFilter("Open", { filter: null, search: "x" });
    expect(saved.ok && gridNamedFilterPreset("saved-1", saved.value)).toEqual({
      id: "saved-1",
      label: "Open",
      filter: null,
      search: "x",
    });
  });
});
