import type { GridFilterGroup, GridMatch, GridTreeQuery } from "@repo/contracts";
import { describe, expect, it } from "vite-plus/test";

import { defineGridCatalog } from "../grid-catalog.js";
import { analyseGroups } from "../grid-groups.js";
import { GridRefusal } from "../grid-refusal.js";
import { matchTest, treeLevel } from "../grid-tree.js";
import { facetRows, pageRows, selectRows } from "../in-memory-grid.js";
import { type GridRecord, type RecordField, recordCatalog } from "../record-catalog.js";

/** A text field, sortable and searchable. */
function text(name: string): RecordField {
  return { name, kind: "text", sortable: true, searchable: true, groupable: false, measure: null };
}

const FIELDS: readonly RecordField[] = [
  text("id"),
  text("parentId"),
  text("title"),
  { name: "pages", kind: "number", sortable: true, searchable: false, groupable: false, measure: null },
];
const TREE = recordCatalog(FIELDS, "id", "parentId");
const FLAT = recordCatalog(FIELDS, "id");

/** A proposal's outline: two chapters, one with a nested section, and a chapter with nothing under it. */
const ROWS: readonly GridRecord[] = [
  { id: "front", parentId: null, title: "Front matter", pages: 12 },
  { id: "front-cover", parentId: "front", title: "Cover page", pages: 1 },
  { id: "front-summary", parentId: "front", title: "Executive summary", pages: 9 },
  { id: "approach", parentId: null, title: "Technical approach", pages: 41 },
  { id: "approach-architecture", parentId: "approach", title: "System architecture", pages: 27 },
  { id: "approach-api", parentId: "approach-architecture", title: "API documentation", pages: 12 },
  { id: "pricing", parentId: null, title: "Financial projections", pages: 16 },
];

/** A query of the level under `parentId`, with a search, a filter and a sort. */
function query(parts: Partial<GridTreeQuery> = {}): GridTreeQuery {
  return {
    sorting: [],
    filter: null,
    search: "",
    pagination: { kind: "offset", pageIndex: 0, pageSize: 50 },
    grouping: [],
    ...parts,
  };
}

/** The ids of a page's rows. */
function ids(rows: readonly GridRecord[]): readonly string[] {
  return rows.map((row: GridRecord): string => String(row.id));
}

describe("pageRows over tree rows", () => {
  it("answers the top level without a parent or with null, in id order unless sorted, each row with its child count", () => {
    for (const parentId of [undefined, null]) {
      const page = pageRows(ROWS, TREE, query(parentId === undefined ? {} : { parentId }));
      expect(ids(page.rows)).toEqual(["approach", "front", "pricing"]);
      expect(page.total).toBe(3);
      expect(page.tree).toEqual([
        { childCount: 1, matched: true },
        { childCount: 2, matched: true },
        { childCount: 0, matched: true },
      ]);
    }
  });

  it("answers one parent's children, sorted within their level", () => {
    const page = pageRows(
      ROWS,
      TREE,
      query({ parentId: "front", sorting: [{ field: "pages", direction: "desc", nulls: "last" }] }),
    );
    expect(ids(page.rows)).toEqual(["front-summary", "front-cover"]);
    expect(pageRows(ROWS, TREE, query({ parentId: "nowhere" })).rows).toEqual([]);
  });

  it("keeps the rows above a nested match for context, and says which rows matched themselves", () => {
    const top = pageRows(ROWS, TREE, query({ search: "api" }));
    expect(ids(top.rows)).toEqual(["approach"]);
    expect(top.tree).toEqual([{ childCount: 1, matched: false }]);

    const middle = pageRows(ROWS, TREE, query({ search: "api", parentId: "approach" }));
    expect(ids(middle.rows)).toEqual(["approach-architecture"]);
    expect(middle.tree).toEqual([{ childCount: 1, matched: false }]);

    const leaf = pageRows(ROWS, TREE, query({ search: "api", parentId: "approach-architecture" }));
    expect(leaf.tree).toEqual([{ childCount: 0, matched: true }]);
  });

  it("filters every level alike, a parent that matches keeping only its matching children", () => {
    const filter: GridFilterGroup = {
      kind: "group",
      combinator: "and",
      children: [{ kind: "condition", field: "pages", operator: "gte", value: 10 }],
    };
    const top = pageRows(ROWS, TREE, query({ filter }));
    expect(ids(top.rows)).toEqual(["approach", "front", "pricing"]);
    expect(top.tree).toEqual([
      { childCount: 1, matched: true },
      { childCount: 0, matched: true },
      { childCount: 0, matched: true },
    ]);
    expect(pageRows(ROWS, TREE, query({ filter, parentId: "front" })).rows).toEqual([]);
  });

  it("pages a level by cursor, and a cursor of one level does not read on another", () => {
    const first = pageRows(ROWS, TREE, query({ pagination: { kind: "cursor", cursor: null, pageSize: 2 } }));
    expect(ids(first.rows)).toEqual(["approach", "front"]);
    expect(first.nextCursor).not.toBeNull();
    const cursor = first.nextCursor ?? "";
    const next = pageRows(ROWS, TREE, query({ pagination: { kind: "cursor", cursor, pageSize: 2 } }));
    expect(ids(next.rows)).toEqual(["pricing"]);
    expect(() => pageRows(ROWS, TREE, query({ parentId: "front", pagination: { kind: "cursor", cursor, pageSize: 2 } }))).toThrow(
      GridRefusal,
    );
  });

  it("refuses a parent asked of rows that form no tree, and answers them flat without one", () => {
    expect(() => pageRows(ROWS, FLAT, query({ parentId: "front" }))).toThrow(GridRefusal);
    const flat = pageRows(ROWS, FLAT, query({ parentId: null }));
    expect(flat.rows).toHaveLength(ROWS.length);
    expect(flat.tree).toBeUndefined();
  });

  it("walks a cycle in the stored rows without running away", () => {
    const cycle: readonly GridRecord[] = [
      { id: "a", parentId: "b", title: "First" },
      { id: "b", parentId: "a", title: "Second" },
      { id: "c", parentId: null, title: "Top" },
    ];
    const level = treeLevel(cycle, TREE, (row: GridRecord): boolean => row.title === "Second", "b");
    expect(ids(level.rows)).toEqual(["a"]);
    expect(level.nodeOf(cycle.at(0) ?? {})).toEqual({ childCount: 1, matched: false });
  });
});

describe("a tree's match modes", () => {
  it("shows every row under a parent that matches, as matched, under treeMatch subtree", () => {
    const top = pageRows(ROWS, TREE, query({ search: "technical", treeMatch: "subtree" }));
    expect(ids(top.rows)).toEqual(["approach"]);
    expect(top.tree).toEqual([{ childCount: 1, matched: true }]);
    const middle = pageRows(ROWS, TREE, query({ search: "technical", treeMatch: "subtree", parentId: "approach" }));
    expect(middle.tree).toEqual([{ childCount: 1, matched: true }]);
    const leaf = pageRows(ROWS, TREE, query({ search: "technical", treeMatch: "subtree", parentId: "approach-architecture" }));
    expect(ids(leaf.rows)).toEqual(["approach-api"]);
    expect(pageRows(ROWS, TREE, query({ search: "technical", parentId: "approach" })).rows).toEqual([]);
  });

  it("keeps a parent for a child that matches, with only its matching children, under treeMatch subtree", () => {
    const top = pageRows(ROWS, TREE, query({ search: "cover", treeMatch: "subtree" }));
    expect(ids(top.rows)).toEqual(["front"]);
    expect(top.tree).toEqual([{ childCount: 1, matched: false }]);
    expect(ids(pageRows(ROWS, TREE, query({ search: "cover", treeMatch: "subtree", parentId: "front" })).rows)).toEqual([
      "front-cover",
    ]);
    expect(ids(pageRows(ROWS, TREE, query({ search: "cover", treeMatch: "path" })).rows)).toEqual(["front"]);
  });

  it("counts, groups and selects the rows a tree shows under its match mode, and the matching rows without one", () => {
    const shown: GridMatch = { filter: null, search: "cover", treeMatch: "subtree" };
    expect(ids(selectRows(ROWS, TREE, { ...shown, sorting: [] }, "body"))).toEqual(["front", "front-cover"]);
    expect(ids(selectRows(ROWS, TREE, { ...shown, treeMatch: undefined, sorting: [] }, "body"))).toEqual(["front-cover"]);
    expect(ids(selectRows(ROWS, FLAT, { ...shown, sorting: [] }, "body"))).toEqual(["front-cover"]);
    const facets = facetRows(ROWS, TREE, { match: { ...shown, search: "technical" }, fields: ["parentId"] });
    expect(
      facets.facets
        .at(0)
        ?.values.map(({ value }) => value)
        .toSorted(),
    ).toEqual(["approach", "approach-architecture", null]);
    const groups = analyseGroups(ROWS, TREE, {
      kind: "groups",
      match: shown,
      levels: [],
      measures: [],
      rowSorting: [],
      grandTotal: false,
      expansion: { default: "collapsed", except: [] },
      pageSizes: [],
      groupPageSizes: [],
      cursors: [],
    });
    expect(groups.rowCount).toBe(2);
  });

  it("walks up a cycle in the stored rows without running away, and remembers each row's answer", () => {
    const cycle: readonly GridRecord[] = [
      { id: "a", parentId: "b", title: "First" },
      { id: "b", parentId: "a", title: "Second" },
      { id: "c", parentId: "d", title: "Under top" },
      { id: "d", parentId: null, title: "Top" },
    ];
    const test = matchTest(cycle, TREE, (row: GridRecord): boolean => row.title === "Top", "subtree");
    expect(cycle.map(test)).toEqual([false, false, true, true]);
    expect(cycle.map(test)).toEqual([false, false, true, true]);
  });
});

describe("a tree's catalog", () => {
  it("takes a nullable text field other than the id as the parent", () => {
    expect(TREE.parentField?.name).toBe("parentId");
    expect(FLAT.parentField).toBeUndefined();
    expect(() => recordCatalog(FIELDS, "id", "pages")).toThrow("The parent field");
    expect(() => recordCatalog(FIELDS, "id", "id")).toThrow("The parent field");
    const id = TREE.idField;
    expect(() => defineGridCatalog([id, { ...id, name: "parent" }], { search: [], id: "id", parent: "parent" })).toThrow(
      "The parent field",
    );
  });

  it("is needed to read a level", () => {
    expect(() => treeLevel(ROWS, FLAT, null, null)).toThrow("no parent field");
  });
});
