// The fake server answers the grid's reads through the API's engine, over the rows a test holds, and at once.
import {
  type GridAnalyticsRequest,
  GridAnalyticsRequestSchema,
  type GridFacetRequest,
  GridFacetRequestSchema,
  type GridQuery,
  GridQuerySchema,
} from "@repo/contracts";
import { describe, expect, it, vi } from "vite-plus/test";

import { fakeGrid, type FakeGridOptions } from "../grid-fake";

/** One row of every kind the fake reads from the values. */
interface Item {
  readonly id: string;
  readonly name: string;
  readonly amount: number;
  readonly active: boolean;
  readonly due: string;
  readonly tags: readonly string[];
  readonly at: number;
  readonly note: string | null;
}

const ITEMS: readonly Item[] = [
  { id: "b", name: "Beta", amount: 250, active: true, due: "2026-01-02", tags: ["x"], at: 2, note: null },
  { id: "a", name: "Alpha", amount: 100, active: false, due: "2026-01-01", tags: ["x", "y"], at: 1, note: "" },
  { id: "c", name: "Gamma", amount: 50, active: true, due: "2026-01-03", tags: [], at: 3, note: null },
];

/** A query of `sorting` and `search`, the first page of ten. */
function query(search = "", sorting: GridQuery["sorting"] = []): GridQuery {
  return GridQuerySchema.parse({
    sorting,
    filter: null,
    search,
    pagination: { kind: "offset", pageIndex: 0, pageSize: 10 },
    grouping: [],
  });
}

/** Counts of `field` among every row. */
function facetsOf(field: string): GridFacetRequest {
  return GridFacetRequestSchema.parse({ match: { filter: null, search: "" }, fields: [field] });
}

/** The groups of `field`, open, with the sum of the amounts and a grand total. */
function groupsBy(field: string): GridAnalyticsRequest {
  return GridAnalyticsRequestSchema.parse({
    kind: "groups",
    match: { filter: null, search: "" },
    levels: [{ field, sort: [] }],
    measures: [{ id: "amount", field: "amount", aggregations: ["sum"], scale: 0, rounding: "half-even" }],
    rowSorting: [],
    grandTotal: true,
    expansion: { default: "expanded", except: [] },
    pageSizes: [50, 50],
    groupPageSizes: [],
    cursors: [],
  });
}

/** The ids of the rows of `page`. */
function idsOf(rows: readonly Item[]): string[] {
  return rows.map((item: Item): string => item.id);
}

describe("fakeGrid", () => {
  const options: FakeGridOptions = { fields: { amount: { kind: "money", currency: "MYR" }, at: { kind: "instant" } } };

  it("pages, sorts and searches the rows as the API would, peeking at once with the test's own row objects", async () => {
    const grid = fakeGrid(ITEMS, options);
    const peeked = grid.source.peek?.(query());
    expect(idsOf(peeked?.rows ?? [])).toEqual(["a", "b", "c"]);
    expect(peeked?.rows.at(0)).toBe(ITEMS.at(1));
    expect(grid.source.peek?.(query())).toBe(peeked);
    const sorted = await grid.source.load(query("", [{ field: "amount", direction: "desc", nulls: "last" }]), {});
    expect(sorted.ok && idsOf(sorted.value.rows)).toEqual(["b", "a", "c"]);
    expect(idsOf(grid.source.peek?.(query("gam"))?.rows ?? [])).toEqual(["c"]);
    expect(grid.source.capabilities.sorting).toBe(true);
    expect(grid.asked.map((ask) => ask.kind)).toEqual(["page", "page", "page"]);
  });

  it("counts, groups and totals, money in its currency", async () => {
    const grid = fakeGrid(ITEMS, options);
    const counts = await grid.facets.facets(facetsOf("active"), {});
    expect(counts.ok && counts.value.facets.at(0)?.values.length).toBe(2);
    const answer = grid.analytics.peek?.(groupsBy("active"));
    expect(answer?.kind === "groups" && answer.rowCount).toBe(3);
    const loaded = await grid.analytics.analyse(groupsBy("active"), {});
    expect(loaded.ok && loaded.value).toBe(answer);
    expect(JSON.stringify(answer)).toContain("MYR");
  });

  it("reads each kind from the values: lists, yes or no, numbers, days and text", async () => {
    const grid = fakeGrid(ITEMS, { search: ["name"] });
    const sortedByDue = await grid.source.load(query("", [{ field: "due", direction: "desc", nulls: "last" }]), {});
    expect(sortedByDue.ok && idsOf(sortedByDue.value.rows)).toEqual(["c", "b", "a"]);
    expect((await grid.facets.facets(facetsOf("tags"), {})).ok).toBe(true);
    expect(grid.source.peek?.(query("x"))?.rows).toEqual([]);
  });

  it("answers a request the engine refuses as an invalid query, and fails on anything else", async () => {
    const grid = fakeGrid(ITEMS);
    const refused = await grid.source.load(query("", [{ field: "nope", direction: "asc", nulls: "last" }]), {});
    expect(refused).toMatchObject({ ok: false, error: { code: "invalid-query" } });
    expect(grid.source.peek?.(query("", [{ field: "nope", direction: "asc", nulls: "last" }]))).toBeNull();
    expect(grid.analytics.peek?.(groupsBy("nope"))).toBeNull();
    expect(() => fakeGrid([{ id: "x", name: "y" }], { rowId: "missing" })).toThrow();
  });

  it("replaces the rows as a write would, telling the analytics' listeners until they leave", () => {
    const grid = fakeGrid(ITEMS, options);
    const before = grid.source.peek?.(query());
    const notify = vi.fn();
    const leave = grid.analytics.subscribe?.(notify);
    const next = ITEMS.slice(0, 1);
    grid.replace(next);
    expect(grid.rows()).toBe(next);
    expect(notify).toHaveBeenCalledOnce();
    expect(grid.source.peek?.(query())).not.toBe(before);
    leave?.();
    grid.replace(ITEMS);
    expect(notify).toHaveBeenCalledOnce();
  });

  it("reads tree rows by their parent field", () => {
    const tree = [
      { id: "root", parent: null, name: "Root" },
      { id: "leaf", parent: "root", name: "Leaf" },
    ];
    const grid = fakeGrid(tree, { parentField: "parent" });
    expect(grid.source.peek?.(query())?.rows.map((row) => row.id)).toEqual(["root"]);
  });
});

describe("fakeGrid that keeps its order", () => {
  it("answers a page asked in no order in the order the rows are held, and a sorted one as asked", () => {
    const grid = fakeGrid(ITEMS, { keepOrder: true });
    expect(grid.source.peek?.(query())?.rows.map((item: Item): string => item.id)).toEqual(["b", "a", "c"]);
    const byAmount = query("", [{ field: "amount", direction: "asc", nulls: "last" }]);
    expect(grid.source.peek?.(byAmount)?.rows.map((item: Item): string => item.id)).toEqual(["c", "a", "b"]);
  });

  it("answers an empty page over no rows, sorted by the id or in its own order", () => {
    const byId = query("", [{ field: "id", direction: "desc", nulls: "last" }]);
    expect(fakeGrid<Item>([]).source.peek?.(byId)).toEqual({ rows: [], total: 0, nextCursor: null });
    expect(fakeGrid<Item>([], { keepOrder: true }).source.peek?.(query())?.rows).toEqual([]);
  });
});
