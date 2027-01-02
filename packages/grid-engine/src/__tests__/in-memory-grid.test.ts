import type { GridFilterCondition, GridFilterGroup, GridMatch, GridPage, GridQuery, GridSort } from "@repo/contracts";
import { describe, expect, it } from "vite-plus/test";

import { ALPHA, gridQuery, only, ROWS, type Row, SAMPLE } from "../../test/grid-rows.js";
import { encodeCursor } from "../cursor-text.js";
import { defineGridCatalog } from "../grid-catalog.js";
import { GridRefusal } from "../grid-refusal.js";
import {
  compilePredicate,
  compareSortKeys,
  facetRows,
  withoutOwnFilter,
  orRefuse,
  pageRows,
  selectRows,
  unreadableField,
} from "../in-memory-grid.js";

const ids = (rows: readonly Row[]): string[] => rows.map(({ id }: Row): string => id);
const sortBy = (field: string, direction: GridSort["direction"], nulls: GridSort["nulls"] = "last"): GridSort[] => [
  { field, direction, nulls },
];

/** The error a call fails with, which must be a validation error. */
function refusal(call: () => object): Record<string, string[]> {
  try {
    call();
  } catch (error) {
    if (error instanceof GridRefusal) return error.fieldErrors;
    throw error;
  }
  throw new Error("It did not fail");
}

/** Reads every page by cursor, and the ids in the order they came. */
function readAll(query: GridQuery, rows: readonly Row[] = SAMPLE): string[] {
  const seen: string[] = [];
  let cursor: string | null = null;
  do {
    const page: GridPage<Row> = pageRows(rows, ROWS, { ...query, pagination: { kind: "cursor", cursor, pageSize: 2 } });
    seen.push(...ids(page.rows));
    cursor = page.nextCursor;
  } while (cursor !== null);
  return seen;
}

describe("sorting", () => {
  it("orders by the unique field when nothing else is asked", () => {
    expect(ids(pageRows(SAMPLE, ROWS, gridQuery()).rows)).toEqual(["a", "b", "c", "d", "e", "f"]);
  });

  it("orders text as a person does, without regard to capitals and with 9 before 10", () => {
    expect(ids(pageRows(SAMPLE, ROWS, gridQuery({ sorting: sortBy("name", "asc") })).rows)).toEqual([
      "a",
      "b",
      "e",
      "f",
      "d",
      "c",
    ]);
  });

  it("breaks ties with the unique field, and puts empty values first or last whatever the direction", () => {
    expect(ids(pageRows(SAMPLE, ROWS, gridQuery({ sorting: sortBy("amount", "desc") })).rows)).toEqual([
      "f",
      "b",
      "c",
      "a",
      "e",
      "d",
    ]);
    expect(ids(pageRows(SAMPLE, ROWS, gridQuery({ sorting: sortBy("score", "asc", "first") })).rows)).toEqual([
      "b",
      "d",
      "e",
      "a",
      "c",
      "f",
    ]);
    expect(ids(pageRows(SAMPLE, ROWS, gridQuery({ sorting: sortBy("score", "desc", "last") })).rows)).toEqual([
      "f",
      "c",
      "a",
      "e",
      "b",
      "d",
    ]);
    expect(ids(pageRows(SAMPLE, ROWS, gridQuery({ sorting: sortBy("active", "asc") })).rows)).toEqual([
      "b",
      "d",
      "f",
      "a",
      "c",
      "e",
    ]);
  });

  it("refuses a field it may not sort by", () => {
    expect(refusal(() => pageRows(SAMPLE, ROWS, gridQuery({ sorting: sortBy("flag", "asc") })))).toEqual({
      "body.sorting.0.field": ["No column flag can be sorted"],
    });
  });
});

describe("pages", () => {
  it("opens any numbered page, with the total of all matches", () => {
    const page = pageRows(SAMPLE, ROWS, gridQuery({ pagination: { kind: "offset", pageIndex: 1, pageSize: 4 } }));

    expect(page).toEqual({ rows: SAMPLE.slice(4), total: 6, nextCursor: null });
    expect(pageRows(SAMPLE, ROWS, gridQuery({ pagination: { kind: "offset", pageIndex: 9, pageSize: 4 } }))).toEqual({
      rows: [],
      total: 6,
      nextCursor: null,
    });
  });

  it("reads every match once from cursor to cursor, in the order asked for", () => {
    const query = gridQuery({
      sorting: sortBy("score", "asc", "first"),
      filter: only({ kind: "condition", field: "id", operator: "neq", value: "c" }),
    });

    expect(readAll(query)).toEqual(["b", "d", "e", "a", "f"]);
    expect(pageRows(SAMPLE, ROWS, { ...query, pagination: { kind: "cursor", cursor: null, pageSize: 2 } }).total).toBe(5);
  });

  it("goes on after the last row it gave, also when that row is gone and others came", () => {
    const query = gridQuery({ sorting: sortBy("amount", "asc"), pagination: { kind: "cursor", cursor: null, pageSize: 2 } });
    const first = pageRows(SAMPLE, ROWS, query);
    const changed = [...SAMPLE.filter(({ id }: Row): boolean => id !== "e"), { ...ALPHA, id: "g", amount: 1 }];

    expect(ids(first.rows)).toEqual(["d", "e"]);
    expect(
      ids(pageRows(changed, ROWS, { ...query, pagination: { kind: "cursor", cursor: first.nextCursor, pageSize: 9 } }).rows),
    ).toEqual(["g", "a", "b", "c", "f"]);
  });

  it("ends with an empty page when nothing comes after the cursor", () => {
    const query = gridQuery({ pagination: { kind: "cursor", cursor: null, pageSize: 5 } });
    const first = pageRows(SAMPLE, ROWS, query);
    const shorter = SAMPLE.slice(0, 5);

    expect(pageRows(shorter, ROWS, { ...query, pagination: { kind: "cursor", cursor: first.nextCursor, pageSize: 5 } })).toEqual({
      rows: [],
      total: 5,
      nextCursor: null,
    });
  });

  it("keeps only the last row's id in a cursor whose sort values are too long, and goes on from that row", () => {
    const long = SAMPLE.map((row: Row): Row => ({ ...row, name: `${row.id}${"é".repeat(300)}` }));
    const query = gridQuery({ sorting: sortBy("name", "asc"), pagination: { kind: "cursor", cursor: null, pageSize: 2 } });
    const first = pageRows(long, ROWS, query);

    expect(first.nextCursor?.length).toBeLessThan(100);
    expect(readAll(query, long)).toEqual(["a", "b", "c", "d", "e", "f"]);

    const gone = long.filter(({ id }: Row): boolean => id !== "b");
    expect(
      refusal(() => pageRows(gone, ROWS, { ...query, pagination: { kind: "cursor", cursor: first.nextCursor, pageSize: 2 } })),
    ).toEqual({
      "body.pagination.cursor": ["The row this page ended at is gone. Start again from the first page"],
    });
  });

  it("refuses a cursor of another query, and one that is not a cursor", () => {
    const query = gridQuery({ pagination: { kind: "cursor", cursor: null, pageSize: 2 } });
    const { nextCursor } = pageRows(SAMPLE, ROWS, query);
    const other = { ...query, search: "a", pagination: { kind: "cursor", cursor: nextCursor, pageSize: 2 } } satisfies GridQuery;

    for (const invalid of [
      other,
      { ...query, pagination: { kind: "cursor", cursor: "nonsense", pageSize: 2 } } satisfies GridQuery,
    ]) {
      expect(refusal(() => pageRows(SAMPLE, ROWS, invalid))).toEqual({
        "body.pagination.cursor": ["Start again from the first page"],
      });
    }
    const forged = encodeCursor({ kind: "key", query: "x", key: [] });
    expect(
      refusal(() => pageRows(SAMPLE, ROWS, { ...query, pagination: { kind: "cursor", cursor: forged, pageSize: 2 } })),
    ).toEqual({
      "body.pagination.cursor": ["Start again from the first page"],
    });
  });

  it("refuses grouping, which the grid does on the rows it shows", () => {
    expect(refusal(() => pageRows(SAMPLE, ROWS, gridQuery({ grouping: ["active"] })))).toEqual({
      "body.grouping": ["This grid groups the rows it shows itself"],
    });
  });

  it("refuses a filter on a field outside the allow-list", () => {
    expect(
      refusal(() =>
        pageRows(SAMPLE, ROWS, gridQuery({ filter: only({ kind: "condition", field: "secret", operator: "isEmpty" }) })),
      ),
    ).toEqual({
      "body.filter.children.0.field": ["No column secret can be filtered"],
    });
  });
});

describe("selectRows", () => {
  it("gives every match in the order asked for", () => {
    const request = {
      sorting: sortBy("at", "desc"),
      filter: only({ kind: "condition", field: "active", operator: "eq", value: true }),
      search: "",
    };

    expect(ids(selectRows(SAMPLE, ROWS, request, "body"))).toEqual(["e", "c", "a"]);
  });

  it("refuses an unknown field by its place in the request", () => {
    expect(
      refusal(() => selectRows(SAMPLE, ROWS, { sorting: sortBy("secret", "asc"), filter: null, search: "" }, "body.query")),
    ).toEqual({
      "body.query.sorting.0.field": ["No column secret can be sorted"],
    });
  });

  it("refuses a filter on a column it cannot filter by as an unreadable match, naming the column", () => {
    const filter: GridFilterGroup = {
      kind: "group",
      combinator: "and",
      children: [
        { kind: "condition", field: "active", operator: "eq", value: true },
        only({ kind: "condition", field: "secret", operator: "eq", value: "x" }),
      ],
    };
    let thrown: GridRefusal | null = null;
    try {
      selectRows(SAMPLE, ROWS, { sorting: [], filter, search: "" }, "body.match");
    } catch (error) {
      if (error instanceof GridRefusal) thrown = error;
    }

    expect(thrown?.refusal).toEqual({ code: "unreadable-match", field: "secret" });
    expect(thrown?.message).toBe(
      "The rows could not be found: the filter on secret cannot be read here. Clear that filter and try again",
    );
    expect(thrown?.fieldErrors).toEqual({
      "body.match.filter.children.1.children.0.field": ["No column secret can be filtered"],
    });
    expect(unreadableField(null, ROWS)).toBeNull();
    expect(unreadableField(only({ kind: "condition", field: "active", operator: "eq", value: true }), ROWS)).toBeNull();
  });

  it("refuses a filter it can read but not as asked without naming a column", () => {
    const filter = only({ kind: "condition", field: "active", operator: "contains", value: "x" });
    let thrown: GridRefusal | null = null;
    try {
      selectRows(SAMPLE, ROWS, { sorting: [], filter, search: "" }, "body.match");
    } catch (error) {
      if (error instanceof GridRefusal) thrown = error;
    }

    expect(thrown?.refusal).toBeNull();
    expect(thrown?.message).toBe("The grid query is not valid");
  });
});

const ACTIVE: GridFilterCondition = { kind: "condition", field: "active", operator: "eq", value: true };
const FLAGGED: GridFilterCondition = { kind: "condition", field: "flag", operator: "eq", value: true };

describe("facetRows", () => {
  it("counts the values of each field among the matches, the most frequent first and empty values last", () => {
    const match = { filter: only({ kind: "condition", field: "id", operator: "neq", value: "f" }), search: "" };

    expect(facetRows(SAMPLE, ROWS, { match, fields: ["flag", "active", "amount"] })).toEqual({
      facets: [
        {
          field: "flag",
          values: [
            { value: true, count: 2 },
            { value: null, count: 2 },
            { value: false, count: 1 },
          ],
          otherCount: 0,
        },
        {
          field: "active",
          values: [
            { value: true, count: 3 },
            { value: false, count: 2 },
          ],
          otherCount: 0,
        },
        {
          field: "amount",
          values: [
            { value: 20, count: 2 },
            { value: -5, count: 1 },
            { value: 0, count: 1 },
            { value: 10, count: 1 },
          ],
          otherCount: 0,
        },
      ],
    });
  });

  it("counts each field without its own filter, so a picked value leaves the others to pick", () => {
    const match: GridMatch = { filter: { kind: "group", combinator: "and", children: [ACTIVE, FLAGGED] }, search: "" };

    expect(facetRows(SAMPLE, ROWS, { match, fields: ["active", "flag", "amount"] }).facets).toEqual([
      // Without active = true: the rows whose flag is true (a, d).
      {
        field: "active",
        values: [
          { value: false, count: 1 },
          { value: true, count: 1 },
        ],
        otherCount: 0,
      },
      // Without flag = true: the active rows (a, c, e).
      {
        field: "flag",
        values: [
          { value: false, count: 1 },
          { value: true, count: 1 },
          { value: null, count: 1 },
        ],
        otherCount: 0,
      },
      // Under both: a only.
      { field: "amount", values: [{ value: 10, count: 1 }], otherCount: 0 },
    ]);
  });

  it("leaves out only the conditions of the field alone, joined by and at the top", () => {
    const either: GridFilterGroup = { kind: "group", combinator: "or", children: [ACTIVE, FLAGGED] };
    const flags: GridFilterGroup = { kind: "group", combinator: "or", children: [FLAGGED, { ...FLAGGED, value: false }] };
    const nested: GridFilterGroup = { kind: "group", combinator: "and", children: [flags, ACTIVE] };

    expect(withoutOwnFilter(null, "flag")).toBeNull();
    expect(withoutOwnFilter(either, "flag")).toBe(either);
    expect(withoutOwnFilter(flags, "flag")).toBeNull();
    expect(withoutOwnFilter(nested, "flag")).toEqual(only(ACTIVE));
    expect(withoutOwnFilter(nested, "amount")).toBe(nested);
    // An or over another field too is kept whole: leaving a part out would narrow it.
    expect(facetRows(SAMPLE, ROWS, { match: { filter: either, search: "" }, fields: ["active"] }).facets).toEqual([
      {
        field: "active",
        values: [
          { value: true, count: 3 },
          { value: false, count: 1 },
        ],
        otherCount: 0,
      },
    ]);
    expect(facetRows(SAMPLE, ROWS, { match: { filter: nested, search: "" }, fields: ["flag", "active"] }).facets).toEqual([
      {
        field: "flag",
        values: [
          { value: false, count: 1 },
          { value: true, count: 1 },
          { value: null, count: 1 },
        ],
        otherCount: 0,
      },
      {
        field: "active",
        values: [
          { value: false, count: 2 },
          { value: true, count: 2 },
        ],
        otherCount: 0,
      },
    ]);
  });

  it("lists at most 100 values and counts the rest", () => {
    const many = Array.from({ length: 150 }, (_: undefined, index: number): Row => ({
      ...ALPHA,
      id: `r${index}`,
      amount: index % 120,
    }));
    const [facet] = facetRows(many, ROWS, { match: { filter: null, search: "" }, fields: ["amount"] }).facets;

    expect(facet?.values).toHaveLength(100);
    expect(facet?.values.slice(0, 2)).toEqual([
      { value: 0, count: 2 },
      { value: 1, count: 2 },
    ]);
    expect(facet?.otherCount).toBe(20);
  });

  it("refuses a field outside the allow-list and a filter that does not translate, together", () => {
    const match = { filter: only({ kind: "condition", field: "secret", operator: "isEmpty" }), search: "" };

    expect(refusal(() => facetRows(SAMPLE, ROWS, { match, fields: ["active", "password"] }))).toEqual({
      "body.match.filter.children.0.field": ["No column secret can be filtered"],
      "body.fields": ["No column password can be counted"],
    });
    expect(refusal(() => facetRows(SAMPLE, ROWS, { match: { filter: null, search: "" }, fields: ["password"] }))).toEqual({
      "body.fields": ["No column password can be counted"],
    });
    expect(refusal(() => facetRows(SAMPLE, ROWS, { match, fields: ["active"] }))).toEqual({
      "body.match.filter.children.0.field": ["No column secret can be filtered"],
    });
  });
});

describe("orRefuse", () => {
  it("gives the value of a translation", () => {
    expect(orRefuse({ ok: true, value: 1 })).toBe(1);
  });
});

describe("a catalog whose field reads text that is a number", () => {
  it("orders by the text the field holds", () => {
    const catalog = defineGridCatalog<Row>(
      [{ name: "id", kind: "text", nullable: false, sortable: true, read: (row: Row): string => String(row.amount) + row.id }],
      { search: [], id: "id" },
    );

    expect(ids(pageRows(SAMPLE, catalog, gridQuery()).rows)).toEqual(["d", "e", "a", "b", "c", "f"]);
  });
});

describe("compiling a translation", () => {
  it("fails for a field the catalog lacks, which only a mistake in the server's own code can name", () => {
    expect(() => compilePredicate({ kind: "null", field: "secret" }, ROWS)).toThrow("has no field secret");
  });

  it("counts a missing sort value as an empty one", () => {
    const compare = compareSortKeys([{ field: "score", direction: "asc", nulls: "first" }], ROWS);

    expect(compare([], [1])).toBe(-1);
    expect(compare([1], [])).toBe(1);
    expect(compare([], [])).toBe(0);
  });

  it("goes on to the next field when two values differ only in capitals", () => {
    const compare = compareSortKeys(
      [
        { field: "name", direction: "asc", nulls: "last" },
        { field: "id", direction: "desc", nulls: "last" },
      ],
      ROWS,
    );

    expect(compare(["Alpha", "a"], ["alpha", "b"])).toBe(1);
  });
});

describe("a catalog whose unique field is a number", () => {
  it("orders by its numbers", () => {
    const catalog = defineGridCatalog<Row>(
      [{ name: "amount", kind: "number", nullable: false, sortable: true, read: (row: Row): number => row.amount }],
      { search: [], id: "amount" },
    );
    const distinct = SAMPLE.filter(({ id }: Row): boolean => id !== "c");

    expect(ids(pageRows(distinct, catalog, gridQuery()).rows)).toEqual(["d", "e", "a", "b", "f"]);
  });
});
