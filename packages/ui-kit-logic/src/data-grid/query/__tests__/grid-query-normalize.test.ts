import {
  GRID_MAX_GROUPING,
  GRID_MAX_PAGE_SIZE,
  GRID_MAX_SEARCH_LENGTH,
  GRID_MAX_SORTS,
  GridQuerySchema,
  planGridQuery,
} from "@repo/contracts";
import * as fc from "fast-check";
import { describe, expect, it } from "vite-plus/test";

import { sampleCatalog, sampleQueryArbitrary } from "../../../../test/data-grid/grid-fixtures";
import {
  createGridFieldCatalog,
  createMemoryGridWarnings,
  emptyGridQuery,
  type GridCellInput,
  type GridFieldDefinition,
  normalizeGridQuery,
} from "../../index";

const catalog = sampleCatalog();
const defaults = emptyGridQuery(20);

/** The query normalised, with the codes and subjects of its warnings. */
function normalize(input: object): { query: object; warnings: string[] } {
  const warnings = createMemoryGridWarnings();
  const query = normalizeGridQuery(input, catalog, defaults, warnings);
  return { query, warnings: warnings.list().map((warning) => `${warning.code}:${warning.subject}`) };
}

describe("normalizeGridQuery", () => {
  it("fills every missing part from the defaults", () => {
    expect(normalize({})).toEqual({ query: defaults, warnings: [] });
  });

  it("keeps every valid query of the catalogue as it is", () => {
    fc.assert(
      fc.property(sampleQueryArbitrary, (query) => {
        expect(normalize(query)).toEqual({ query, warnings: [] });
      }),
    );
  });

  it("takes the default, with a warning, for each part that cannot be read", () => {
    const { query, warnings } = normalize({ sorting: "title", filter: "x", search: 3, pagination: [], grouping: {} });
    expect(query).toEqual(defaults);
    expect(warnings).toEqual([
      "query-invalid:sorting",
      "query-invalid:filter",
      "query-invalid:search",
      "query-invalid:pagination",
      "query-invalid:grouping",
    ]);
  });

  it("drops sorts that cannot be read, name no sortable column, or repeat a column", () => {
    const { query, warnings } = normalize({
      sorting: [
        { field: "title", direction: "asc", nulls: "last" },
        { field: "title", direction: "desc", nulls: "last" },
        { field: "tags", direction: "asc", nulls: "last" },
        { field: "ghost", direction: "asc", nulls: "last" },
        { field: "revenue", direction: "up" },
        null,
      ],
    });
    expect(query).toMatchObject({ sorting: [{ field: "title", direction: "asc", nulls: "last" }] });
    expect(warnings).toEqual([
      "sort-without-column:title",
      "sort-without-column:tags",
      "sort-without-column:ghost",
      "query-invalid:sorting.4",
      "query-invalid:sorting.5",
    ]);
  });

  it("keeps the first sorts and groupings past their bounds", () => {
    const fields = Array.from({ length: GRID_MAX_SORTS + 1 }, (_: undefined, index: number) => `f${index}`);
    const wide = createGridFieldCatalog(
      fields.map((id: string): GridFieldDefinition<object> => ({ id, kind: "number", label: id, read: (): GridCellInput => 1 })),
      createMemoryGridWarnings(),
    );
    const warnings = createMemoryGridWarnings();
    const query = normalizeGridQuery(
      {
        sorting: fields.map((field: string) => ({ field, direction: "asc", nulls: "last" })),
        grouping: fields.slice(0, GRID_MAX_GROUPING + 1),
      },
      wide,
      defaults,
      warnings,
    );
    expect(query.sorting).toHaveLength(GRID_MAX_SORTS);
    expect(query.grouping).toEqual(fields.slice(0, GRID_MAX_GROUPING));
    expect(warnings.list().map((warning) => warning.code)).toEqual(["query-limit-exceeded", "query-limit-exceeded"]);
  });

  it("drops groupings that name no column or repeat one", () => {
    expect(normalize({ grouping: ["status", "status", "ghost", 3] })).toEqual({
      query: { ...defaults, grouping: ["status"] },
      warnings: ["grouping-without-column:status", "grouping-without-column:ghost", "grouping-without-column:grouping.3"],
    });
  });

  it("cuts a search to its bound, and keeps an empty filter as no filter", () => {
    const { query, warnings } = normalize({ search: "x".repeat(GRID_MAX_SEARCH_LENGTH + 10), filter: null });
    expect(query).toMatchObject({ search: "x".repeat(GRID_MAX_SEARCH_LENGTH), filter: null });
    expect(warnings).toEqual(["query-limit-exceeded:search"]);
  });

  it("cuts the page size to its bound, and refuses another kind of page or an unreadable one", () => {
    expect(normalize({ pagination: { kind: "offset", pageIndex: 2, pageSize: 5000 } })).toEqual({
      query: { ...defaults, pagination: { kind: "offset", pageIndex: 2, pageSize: GRID_MAX_PAGE_SIZE } },
      warnings: ["query-limit-exceeded:pagination"],
    });
    expect(normalize({ pagination: { kind: "cursor", cursor: null, pageSize: 10 } })).toEqual({
      query: defaults,
      warnings: ["query-invalid:pagination"],
    });
    expect(normalize({ pagination: { kind: "offset", pageIndex: -1, pageSize: 10 } })).toEqual({
      query: defaults,
      warnings: ["query-invalid:pagination"],
    });
  });

  it("always gives a query the contract accepts and the catalogue's policies plan, whatever the input", () => {
    fc.assert(
      fc.property(
        fc.record({
          sorting: fc.option(
            fc.array(
              fc.record({ field: fc.constantFrom("title", "tags", "x"), direction: fc.string(), nulls: fc.constant("last") }),
            ),
          ),
          filter: fc.option(fc.object({ maxDepth: 4 })),
          search: fc.option(fc.string({ maxLength: 600 })),
          pagination: fc.option(fc.object({ maxDepth: 1 })),
          grouping: fc.option(fc.array(fc.string({ maxLength: 8 }))),
        }),
        (input) => {
          const { query } = normalize(input);
          const parsed = GridQuerySchema.parse(query);
          expect(planGridQuery(parsed, catalog.policies).ok).toBe(true);
        },
      ),
    );
  });
});
