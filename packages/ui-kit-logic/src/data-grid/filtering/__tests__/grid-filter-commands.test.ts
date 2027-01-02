import { GRID_FILTER_MAX_CHILDREN, type GridFilterCondition, type GridFilterGroup, type GridQuery } from "@repo/contracts";
import { describe, expect, it } from "vite-plus/test";

import {
  applyGridFilterCommand,
  createMemoryGridWarnings,
  emptyGridQuery,
  type GridFilterPreset,
  type GridQuickFilter,
  isGridPresetOn,
  isGridQuickFilterOn,
} from "../../index";

const open: GridFilterCondition = { kind: "condition", field: "done", operator: "eq", value: false };
const big: GridFilterCondition = { kind: "condition", field: "revenue", operator: "gte", value: 100 };
const active: GridFilterCondition = { kind: "condition", field: "status", operator: "eq", value: "ACTIVE" };
const and = (...children: GridFilterGroup["children"]): GridFilterGroup => ({ kind: "group", combinator: "and", children });
const or = (...children: GridFilterGroup["children"]): GridFilterGroup => ({ kind: "group", combinator: "or", children });
const onPage = (filter: GridFilterGroup | null, search = ""): GridQuery => ({
  ...emptyGridQuery(20),
  filter,
  search,
  pagination: { kind: "offset", pageIndex: 4, pageSize: 20 },
});
const openQuick: GridQuickFilter = { id: "open", label: "Open", node: open };
const openBig: GridQuickFilter = { id: "open-big", label: "Open and big", node: and(open, big) };

describe("applyGridFilterCommand", () => {
  it("removes one chip's condition and goes back to the first page", () => {
    const next = applyGridFilterCommand(onPage(and(open, big)), { type: "remove-filter", path: [1] }, createMemoryGridWarnings());
    expect(next).toEqual({ ...onPage(and(open)), pagination: { kind: "offset", pageIndex: 0, pageSize: 20 } });
  });

  it("clears the filter and the search, and removes the search alone", () => {
    const warnings = createMemoryGridWarnings();
    expect(applyGridFilterCommand(onPage(and(open), "milk"), { type: "clear-filters" }, warnings).filter).toBeNull();
    expect(applyGridFilterCommand(onPage(and(open), "milk"), { type: "clear-filters" }, warnings).search).toBe("");
    expect(applyGridFilterCommand(onPage(and(open), "milk"), { type: "remove-search" }, warnings)).toMatchObject({
      filter: and(open),
      search: "",
    });
  });

  it("sets the search and the filter, keeping the page when what matches is the same", () => {
    const warnings = createMemoryGridWarnings();
    const typed = applyGridFilterCommand(onPage(null, "milk"), { type: "set-search", search: "milk " }, warnings);
    expect(typed).toEqual(onPage(null, "milk "));
    const searched = applyGridFilterCommand(onPage(null, "milk"), { type: "set-search", search: "milk bread" }, warnings);
    expect(searched.pagination).toEqual({ kind: "offset", pageIndex: 0, pageSize: 20 });
    expect(applyGridFilterCommand(onPage(null), { type: "set-filter", filter: and(big) }, warnings).filter).toEqual(and(big));
  });

  it("goes back to the start of a grid that pages by cursor", () => {
    const query: GridQuery = { ...emptyGridQuery(20), pagination: { kind: "cursor", cursor: "40", pageSize: 20 } };
    const next = applyGridFilterCommand(query, { type: "set-filter", filter: and(open) }, createMemoryGridWarnings());
    expect(next.pagination).toEqual({ kind: "cursor", cursor: null, pageSize: 20 });
  });

  it("applies a preset's filter and search, keeping the order", () => {
    const preset: GridFilterPreset = { id: "p", label: "Big", filter: and(big), search: "deal" };
    const query: GridQuery = { ...onPage(and(open)), sorting: [{ field: "title", direction: "asc", nulls: "last" }] };
    const next = applyGridFilterCommand(query, { type: "apply-preset", preset }, createMemoryGridWarnings());
    expect(next).toMatchObject({ filter: and(big), search: "deal", sorting: query.sorting });
    expect(isGridPresetOn(next, preset)).toBe(true);
    expect(isGridPresetOn(query, preset)).toBe(false);
  });
});

describe("quick filters", () => {
  it("turns on by joining the filter's root with AND, and off by leaving it", () => {
    const warnings = createMemoryGridWarnings();
    const on = applyGridFilterCommand(onPage(and(active)), { type: "toggle-quick-filter", quickFilter: openQuick }, warnings);
    expect(on.filter).toEqual(and(active, open));
    expect(isGridQuickFilterOn(on.filter, openQuick)).toBe(true);
    const off = applyGridFilterCommand(on, { type: "toggle-quick-filter", quickFilter: openQuick }, warnings);
    expect(off.filter).toEqual(and(active));
    expect(isGridQuickFilterOn(off.filter, openQuick)).toBe(false);
  });

  it("joins a filter whose root is an OR, and leaves nothing when it was all there was", () => {
    const warnings = createMemoryGridWarnings();
    const on = applyGridFilterCommand(onPage(or(active, big)), { type: "toggle-quick-filter", quickFilter: openQuick }, warnings);
    expect(on.filter).toEqual(and(or(active, big), open));
    const alone = applyGridFilterCommand(onPage(null), { type: "toggle-quick-filter", quickFilter: openQuick }, warnings);
    expect(applyGridFilterCommand(alone, { type: "toggle-quick-filter", quickFilter: openQuick }, warnings).filter).toBeNull();
  });

  it("is on while each part of a quick filter of several parts is there, and adds only what is missing", () => {
    const warnings = createMemoryGridWarnings();
    expect(isGridQuickFilterOn(and(open, active), openBig)).toBe(false);
    const on = applyGridFilterCommand(onPage(and(open, active)), { type: "toggle-quick-filter", quickFilter: openBig }, warnings);
    expect(on.filter).toEqual(and(open, active, big));
    expect(isGridQuickFilterOn(on.filter, openBig)).toBe(true);
    const off = applyGridFilterCommand(on, { type: "toggle-quick-filter", quickFilter: openBig }, warnings);
    expect(off.filter).toEqual(and(active));
  });

  it("is never on when it holds nothing", () => {
    expect(isGridQuickFilterOn(and(open), { id: "none", label: "None", node: and() })).toBe(false);
  });

  it("is not added to a full filter, with a warning", () => {
    const warnings = createMemoryGridWarnings();
    const full = and(
      ...Array.from({ length: GRID_FILTER_MAX_CHILDREN }, (_: undefined, value: number): GridFilterCondition => ({
        kind: "condition",
        field: "revenue",
        operator: "eq",
        value,
      })),
    );
    const query = onPage(full);
    expect(applyGridFilterCommand(query, { type: "toggle-quick-filter", quickFilter: openQuick }, warnings)).toEqual(query);
    expect(warnings.list().map((warning) => warning.code)).toEqual(["query-limit-exceeded"]);
  });
});
