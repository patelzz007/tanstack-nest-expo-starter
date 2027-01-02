import { describe, expect, it } from "vite-plus/test";
import { z } from "zod";

import {
  GRID_MAX_EXPORT_COLUMNS,
  GRID_MAX_OUTCOME_ISSUES,
  GRID_MAX_SELECTION_IDS,
  type GridBulkOutcome,
  GridBulkOutcomeSchema,
  type GridExportRequest,
  GridExportRequestSchema,
  GRID_MAX_FACET_FIELDS,
  GRID_MAX_FACET_VALUES,
  GridFacetRequestSchema,
  type GridFacets,
  GridFacetsSchema,
  type GridFacetValue,
  GRID_EXPORT_MEDIA_TYPES,
  GRID_MAX_EXPORT_TITLE_LENGTH,
  GridFileExportRequestSchema,
  type GridMatch,
  GridMatchSchema,
  type GridSelectionScope,
  GridSelectionScopeSchema,
  GridTimeZoneSchema,
  item,
} from "../index.js";

const match: GridMatch = {
  filter: { kind: "group", combinator: "and", children: [{ kind: "condition", field: "done", operator: "eq", value: true }] },
  search: "milk",
};

/** `count` distinct ids. */
const idsOf = (count: number): string[] => Array.from({ length: count }, (_: undefined, index: number): string => `id-${index}`);

describe("GridMatchSchema", () => {
  it("reads a filter and a search, and nothing else", () => {
    expect(GridMatchSchema.parse(match)).toEqual(match);
    expect(GridMatchSchema.parse({ filter: null, search: "" })).toEqual({ filter: null, search: "" });
    expect(GridMatchSchema.safeParse({ ...match, sorting: [] }).success).toBe(false);
    expect(GridMatchSchema.safeParse({ filter: null }).success).toBe(false);
  });
});

describe("GridSelectionScopeSchema", () => {
  const Scope = GridSelectionScopeSchema(z.string().min(1).toLowerCase());

  it("reads picked rows, with each id in the endpoint's own form", () => {
    expect(Scope.parse({ kind: "explicit", ids: ["A", "b"] })).toEqual({ kind: "explicit", ids: ["a", "b"] });
  });

  it("reads everything matching a query, less the excluded rows, with the count the person confirmed", () => {
    const scope: GridSelectionScope = { kind: "all-matching", match, excluded: ["x"], expectedCount: 20 };

    expect(Scope.parse(scope)).toEqual(scope);
    expect(Scope.parse({ ...scope, excluded: [], expectedCount: 0 })).toMatchObject({ excluded: [], expectedCount: 0 });
  });

  it("refuses an empty pick, a repeated id and more ids than the bound", () => {
    expect(Scope.safeParse({ kind: "explicit", ids: [] }).success).toBe(false);
    expect(Scope.safeParse({ kind: "explicit", ids: ["a", "A"] }).success).toBe(false);
    expect(Scope.safeParse({ kind: "explicit", ids: idsOf(GRID_MAX_SELECTION_IDS) }).success).toBe(true);
    expect(Scope.safeParse({ kind: "explicit", ids: idsOf(GRID_MAX_SELECTION_IDS + 1) }).success).toBe(false);
    const all = { kind: "all-matching", match, excluded: idsOf(GRID_MAX_SELECTION_IDS + 1), expectedCount: 1 };
    expect(Scope.safeParse(all).success).toBe(false);
  });

  it("refuses an all-matching scope without a whole count, and a pick that carries one", () => {
    for (const expectedCount of [-1, 1.5, undefined]) {
      expect(Scope.safeParse({ kind: "all-matching", match, excluded: [], expectedCount }).success).toBe(false);
    }
    expect(Scope.safeParse({ kind: "explicit", ids: ["a"], expectedCount: 1 }).success).toBe(false);
    expect(Scope.safeParse({ kind: "everything" }).success).toBe(false);
  });
});

describe("GridBulkOutcomeSchema", () => {
  const issue = { rowId: "a", columnId: null, message: "This todo is locked" };
  const outcomes: GridBulkOutcome[] = [
    { kind: "applied", affected: 3 },
    { kind: "rejected", reason: "1 todo is locked", issues: [issue] },
    { kind: "conflict", expectedCount: 3, actualCount: 2, issues: [{ ...issue, columnId: "done" }] },
  ];

  it.each(outcomes)("reads the outcome $kind, and encodes it as an endpoint's output", (outcome) => {
    const { schema } = item(GridBulkOutcomeSchema);

    expect(GridBulkOutcomeSchema.parse(outcome)).toEqual(outcome);
    expect(schema.parse(z.encode(schema, outcome))).toEqual(outcome);
  });

  it("refuses more issues than the bound, an empty message and a negative count", () => {
    const issues = Array.from({ length: GRID_MAX_OUTCOME_ISSUES + 1 }, () => issue);
    expect(GridBulkOutcomeSchema.safeParse({ kind: "rejected", reason: "Many", issues }).success).toBe(false);
    expect(GridBulkOutcomeSchema.safeParse({ kind: "rejected", reason: "", issues: [] }).success).toBe(false);
    expect(GridBulkOutcomeSchema.safeParse({ kind: "rejected", reason: "x", issues: [{ ...issue, message: "" }] }).success).toBe(
      false,
    );
    expect(GridBulkOutcomeSchema.safeParse({ kind: "applied", affected: -1 }).success).toBe(false);
  });
});

describe("GridTimeZoneSchema", () => {
  it.each(["UTC", "Asia/Kuala_Lumpur", "America/New_York"])("reads %s", (zone) => {
    expect(GridTimeZoneSchema.parse(zone)).toBe(zone);
  });

  it.each(["", "Mars/Olympus_Mons", "x".repeat(65)])("refuses %j", (zone) => {
    expect(GridTimeZoneSchema.safeParse(zone).success).toBe(false);
  });
});

describe("GridExportRequestSchema", () => {
  const request: GridExportRequest = {
    sorting: [{ field: "createdAt", direction: "desc", nulls: "last" }],
    ...match,
    columns: [
      { field: "title", header: "Title" },
      { field: "createdAt", header: "Created" },
    ],
    timeZone: "Asia/Kuala_Lumpur",
  };

  it("reads the query, the columns in their order and the viewer's time zone", () => {
    expect(GridExportRequestSchema.parse(request)).toEqual(request);
  });

  it("refuses a request without columns, with a column twice, or with more than the bound", () => {
    const columns = Array.from({ length: GRID_MAX_EXPORT_COLUMNS + 1 }, (_: undefined, index: number) => ({
      field: `f${index}`,
      header: `F${index}`,
    }));
    for (const invalid of [[], [request.columns.at(0), request.columns.at(0)], columns]) {
      expect(GridExportRequestSchema.safeParse({ ...request, columns: invalid }).success).toBe(false);
    }
    expect(GridExportRequestSchema.safeParse({ ...request, columns: [{ field: "title", header: "" }] }).success).toBe(false);
  });

  it("refuses a page or a grouping, which an export has no use for, and an unknown time zone", () => {
    expect(GridExportRequestSchema.safeParse({ ...request, grouping: [] }).success).toBe(false);
    expect(GridExportRequestSchema.safeParse({ ...request, timeZone: "Nowhere/Else" }).success).toBe(false);
  });
});

describe("GridFileExportRequestSchema", () => {
  const request: GridExportRequest = { sorting: [], ...match, columns: [{ field: "title", header: "Title" }], timeZone: "UTC" };

  it("writes CSV titled Export unless the request names a format and a title", () => {
    expect(GridFileExportRequestSchema.parse(request)).toEqual({ ...request, format: "csv", title: "Export" });
    expect(GridFileExportRequestSchema.parse({ ...request, format: "xlsx", title: " Invoices " })).toMatchObject({
      format: "xlsx",
      title: "Invoices",
    });
    expect(GRID_EXPORT_MEDIA_TYPES.pdf).toBe("application/pdf");
  });

  it("refuses a format it cannot write, and an empty or overlong title", () => {
    expect(GridFileExportRequestSchema.safeParse({ ...request, format: "json" }).success).toBe(false);
    expect(GridFileExportRequestSchema.safeParse({ ...request, title: " " }).success).toBe(false);
    const long = "t".repeat(GRID_MAX_EXPORT_TITLE_LENGTH + 1);
    expect(GridFileExportRequestSchema.safeParse({ ...request, title: long }).success).toBe(false);
  });
});

describe("GridFacetRequestSchema and GridFacetsSchema", () => {
  it("reads the columns to count among the matching rows, each once and at most the bound", () => {
    expect(GridFacetRequestSchema.parse({ match, fields: ["done", "locked"] })).toEqual({ match, fields: ["done", "locked"] });
    const many = Array.from({ length: GRID_MAX_FACET_FIELDS + 1 }, (_: undefined, index: number): string => `f${index}`);
    for (const fields of [[], ["done", "done"], many]) {
      expect(GridFacetRequestSchema.safeParse({ match, fields }).success).toBe(false);
    }
  });

  it("reads the counts of each value, an empty value included, and encodes them as an endpoint's output", () => {
    const facets: GridFacets = {
      facets: [
        {
          field: "done",
          values: [
            { value: true, count: 2 },
            { value: null, count: 1 },
          ],
          otherCount: 0,
        },
        { field: "amount", values: [{ value: 5, count: 1 }], otherCount: 7 },
      ],
    };
    const { schema } = item(GridFacetsSchema);

    expect(schema.parse(z.encode(schema, facets))).toEqual(facets);
  });

  it("refuses a value without rows, and more values than the bound", () => {
    const facet = (values: GridFacetValue[]): GridFacets => ({ facets: [{ field: "a", values, otherCount: 0 }] });
    const many = Array.from({ length: GRID_MAX_FACET_VALUES + 1 }, (_: undefined, index: number) => ({ value: index, count: 1 }));

    expect(GridFacetsSchema.safeParse(facet([{ value: "a", count: 0 }])).success).toBe(false);
    expect(GridFacetsSchema.safeParse(facet(many)).success).toBe(false);
  });
});
