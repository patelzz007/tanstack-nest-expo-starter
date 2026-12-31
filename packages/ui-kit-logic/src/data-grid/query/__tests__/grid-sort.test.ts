import type { GridPlanOrder } from "@repo/contracts";
import * as fc from "fast-check";
import { describe, expect, it } from "vite-plus/test";

import {
  createGridComparatorRegistry,
  createGridFieldCatalog,
  createGridLocaleTextComparator,
  createMemoryGridWarnings,
  defaultGridCellComparator,
  type GridCell,
  type GridCellInput,
  type GridFieldDefinition,
  sortGridRows,
} from "../../index";

interface Row {
  readonly id: string;
  readonly title?: string | null;
  readonly score?: number | null;
  readonly done?: boolean;
  readonly key?: string | number;
  readonly tags?: readonly string[];
}

const definitions: GridFieldDefinition<Row>[] = [
  { id: "title", kind: "text", label: "Title", read: (row: Row): GridCellInput => row.title },
  { id: "score", kind: "number", label: "Score", read: (row: Row): GridCellInput => row.score },
  { id: "done", kind: "boolean", label: "Done", read: (row: Row): GridCellInput => row.done },
  { id: "key", kind: "enum", label: "Key", read: (row: Row): GridCellInput => row.key },
  { id: "tags", kind: "multi", label: "Tags", read: (row: Row): GridCellInput => row.tags, sortable: true },
  { id: "locale", kind: "text", label: "Locale", read: (row: Row): GridCellInput => row.title, comparator: "locale" },
  { id: "custom", kind: "text", label: "Custom", read: (row: Row): GridCellInput => row.title, comparator: "missing" },
];
const catalog = createGridFieldCatalog(definitions, createMemoryGridWarnings());

const by = (field: string, direction: "asc" | "desc" = "asc", nulls: "first" | "last" = "last"): GridPlanOrder => ({
  field,
  direction,
  nulls,
  fieldKind: catalog.get(field)?.kind ?? "text",
});

/** The ids of `rows` sorted by `orderBy`. */
function ids(rows: readonly Row[], orderBy: readonly GridPlanOrder[]): string[] {
  return sortGridRows(rows, orderBy, catalog).map((row: Row): string => row.id);
}

describe("sortGridRows", () => {
  const rows: readonly Row[] = [
    { id: "a", title: "banana", score: 2, done: true, key: "b" },
    { id: "b", title: "Apple", score: null, done: false, key: 10 },
    { id: "c", title: null, score: 1, key: 9 },
    { id: "d", title: "apple", score: 2, done: false, key: "a" },
  ];

  it("sorts text as the API does: case and accents aside, numbers by value, ties by code unit", () => {
    expect(ids(rows, [by("title")])).toEqual(["b", "d", "a", "c"]);
    expect(ids(rows, [by("title", "desc")])).toEqual(["a", "d", "b", "c"]);
  });

  it("puts empty cells first or last as asked, whatever the direction", () => {
    expect(ids(rows, [by("score", "asc", "first")])).toEqual(["b", "c", "a", "d"]);
    expect(ids(rows, [by("score", "desc", "first")])).toEqual(["b", "a", "d", "c"]);
    expect(ids(rows, [by("score", "desc", "last")])).toEqual(["a", "d", "c", "b"]);
  });

  it("sorts by several columns, and keeps the order of rows that tie on all of them", () => {
    expect(ids(rows, [by("score", "desc"), by("title")])).toEqual(["d", "a", "c", "b"]);
    expect(ids(rows, [by("done")])).toEqual(["b", "d", "a", "c"]);
  });

  it("sorts enum keys with numbers first and numerically, then text", () => {
    expect(ids(rows, [by("key")])).toEqual(["c", "b", "d", "a"]);
  });

  it("sorts lists value by value, a list that starts another first", () => {
    const lists: Row[] = [
      { id: "x", tags: ["b"] },
      { id: "y", tags: ["a", "c"] },
      { id: "z", tags: ["a"] },
    ];
    expect(ids(lists, [by("tags")])).toEqual(["z", "y", "x"]);
  });

  it("returns a copy in the same order when there is nothing to sort by, or only unknown columns", () => {
    const sorted = sortGridRows(rows, [], catalog);
    expect(sorted).toEqual(rows);
    expect(sorted).not.toBe(rows);
    expect(ids(rows, [by("ghost")])).toEqual(["a", "b", "c", "d"]);
  });

  it("uses a registered comparator, and the kind's own order (the API's) with a warning for an unknown one", () => {
    const words: Row[] = [
      { id: "1", title: "item 10" },
      { id: "2", title: "item 9" },
      { id: "3", title: "Item 9" },
    ];
    const comparators = createGridComparatorRegistry([["locale", createGridLocaleTextComparator("en")]]);
    const warnings = createMemoryGridWarnings();
    const sorted = (field: string): string[] =>
      sortGridRows(words, [by(field)], catalog, { comparators, warnings }).map((row: Row): string => row.id);
    expect(sorted("locale")).toEqual(["3", "2", "1"]);
    expect(sorted("custom")).toEqual(["3", "2", "1"]);
    expect(warnings.list()).toEqual([
      {
        code: "invalid-option",
        subject: "custom",
        message: 'No comparator "missing" is registered; "custom" sorts by its kind',
      },
    ]);
    expect(sortGridRows(words, [by("custom")], catalog).map((row: Row): string => row.id)).toEqual(["3", "2", "1"]);
  });
});

describe("comparators", () => {
  it("compares cells of the same kind by the kind's order", () => {
    const text = (value: string): GridCell => ({ kind: "text", value, folded: value.toLowerCase() });
    expect(defaultGridCellComparator(text("a"), text("a"))).toBe(0);
    expect(defaultGridCellComparator({ kind: "number", value: 3 }, { kind: "number", value: 1 })).toBe(1);
    expect(defaultGridCellComparator({ kind: "key", value: "a" }, { kind: "key", value: 1 })).toBe(1);
  });

  it("orders text as the API does, and puts a number before text when kinds differ", () => {
    const text = (value: string): GridCell => ({ kind: "text", value, folded: value.toLowerCase() });
    expect(defaultGridCellComparator(text("Todo 9"), text("todo 10"))).toBe(-1);
    expect(defaultGridCellComparator(text("émile"), text("Emile"))).toBe(1);
    expect(defaultGridCellComparator(text("b"), { kind: "number", value: 1 })).toBe(1);
  });

  it("puts an empty cell before any value when called on its own", () => {
    expect(defaultGridCellComparator({ kind: "empty" }, { kind: "number", value: 1 })).toBe(-1);
    expect(defaultGridCellComparator({ kind: "empty" }, { kind: "empty" })).toBe(0);
    expect(defaultGridCellComparator({ kind: "list", values: ["a", "c"] }, { kind: "list", values: ["a"] })).toBe(1);
  });

  it("falls back to the kind's order for cells that are not text in a locale comparator", () => {
    const compare = createGridLocaleTextComparator("en");
    expect(compare({ kind: "number", value: 1 }, { kind: "number", value: 2 })).toBe(-1);
    expect(compare({ kind: "text", value: "a", folded: "a" }, { kind: "text", value: "A", folded: "a" })).toBe(1);
  });
});

describe("sorting properties", () => {
  const rowArbitrary = fc.record({
    id: fc.uuid(),
    title: fc.option(fc.string({ maxLength: 4 }), { nil: null }),
    score: fc.option(fc.integer({ min: -3, max: 3 }), { nil: null }),
  });
  const orderArbitrary = fc.array(
    fc.record({
      field: fc.constantFrom("title", "score"),
      direction: fc.constantFrom<"asc" | "desc">("asc", "desc"),
      nulls: fc.constantFrom<"first" | "last">("first", "last"),
    }),
    { maxLength: 2 },
  );

  it("is deterministic, keeps every row, and sorting again changes nothing", () => {
    fc.assert(
      fc.property(fc.array(rowArbitrary, { maxLength: 30 }), orderArbitrary, (rows, orders) => {
        const orderBy = orders.map((order) => by(order.field, order.direction, order.nulls));
        const once = sortGridRows(rows, orderBy, catalog);
        expect(sortGridRows(rows, orderBy, catalog)).toEqual(once);
        expect(once.toSorted((a, b) => a.id.localeCompare(b.id))).toEqual(rows.toSorted((a, b) => a.id.localeCompare(b.id)));
        expect(sortGridRows(once, orderBy, catalog)).toEqual(once);
      }),
    );
  });

  it("is stable: rows that tie keep their relative order", () => {
    fc.assert(
      fc.property(fc.array(rowArbitrary, { maxLength: 30 }), (rows) => {
        const sorted = sortGridRows(rows, [by("score")], catalog);
        const position = new Map(rows.map((row, index): [string, number] => [row.id, index]));
        sorted.forEach((row, index) => {
          const next = sorted.at(index + 1);
          if (next !== undefined && next.score === row.score) {
            expect(position.get(row.id) ?? 0).toBeLessThan(position.get(next.id) ?? 0);
          }
        });
      }),
    );
  });
});
