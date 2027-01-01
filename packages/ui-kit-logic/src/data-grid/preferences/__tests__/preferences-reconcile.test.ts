import * as fc from "fast-check";
import { describe, expect, it } from "vite-plus/test";

import { columnIdArbitrary, preferencesArbitrary } from "../../../../test/data-grid/preferences-arbitraries";
import { isPivotWidthKey, PIVOT_ROWS_WIDTH_KEY, pivotValueWidthKey } from "../../pivot/pivot-widths";
import { createDefaultGridPreferences, GridPreferencesSchema, type GridPreferences } from "../preferences-document";
import { reconcileGridPreferences } from "../preferences-reconcile";
import { PREFERENCES_WARNING_CODES } from "../preferences-warnings";

const USERS = createDefaultGridPreferences({ gridId: "users" });
const COLUMNS = ["name", "email", "role", "createdAt"];

/** The `users` defaults with some fields changed. */
function users(changes: Partial<GridPreferences>): GridPreferences {
  return { ...USERS, ...changes };
}

describe("reconcileGridPreferences", () => {
  it("turns an empty saved order into the order the columns are defined in", () => {
    const { preferences, warnings } = reconcileGridPreferences(USERS, COLUMNS);

    expect(preferences.columns.order).toEqual(COLUMNS);
    expect(warnings).toEqual([]);
  });

  it("keeps the saved order and puts a new column after the column defined just before it", () => {
    const saved = users({ columns: { ...USERS.columns, order: ["createdAt", "name", "role"] } });

    // `email` is new: it is defined after `name`, so it goes after `name`.
    expect(reconcileGridPreferences(saved, COLUMNS).preferences.columns.order).toEqual(["createdAt", "name", "email", "role"]);
  });

  it("puts a new first column first", () => {
    const saved = users({ columns: { ...USERS.columns, order: ["role", "email"] } });

    expect(reconcileGridPreferences(saved, ["name", "email", "role"]).preferences.columns.order).toEqual([
      "name",
      "role",
      "email",
    ]);
  });

  it("keeps a pivot's widths, which name no column, without a warning", () => {
    const widths = { name: 200, [PIVOT_ROWS_WIDTH_KEY]: 180, [pivotValueWidthKey("amount", "sum")]: 120 };
    const saved = users({ columns: { order: [], widths, visibility: {}, pinning: { start: [], end: [] } } });

    const { preferences, warnings } = reconcileGridPreferences(saved, COLUMNS);

    expect(preferences.columns.widths).toEqual({ name: 200, "pivot:rows": 180, "pivot:value:amount:sum": 120 });
    expect(warnings).toEqual([]);
    expect(isPivotWidthKey("pivotal")).toBe(false);
  });

  it("drops a saved column that no longer exists from every list, with one warning for it", () => {
    const saved = users({
      columns: {
        order: ["nickname", "name"],
        widths: { nickname: 120, name: 200 },
        visibility: { nickname: false, email: false },
        pinning: { start: ["nickname"], end: ["role"] },
      },
      sorting: [
        { columnId: "nickname", direction: "asc", nulls: null },
        { columnId: "name", direction: "desc", nulls: "last" },
      ],
      grouping: ["nickname", "role"],
    });

    const { preferences, warnings } = reconcileGridPreferences(saved, COLUMNS);

    expect(preferences.columns).toEqual({
      order: ["name", "email", "role", "createdAt"],
      widths: { name: 200 },
      visibility: { email: false },
      pinning: { start: [], end: ["role"] },
    });
    expect(preferences.sorting).toEqual([{ columnId: "name", direction: "desc", nulls: "last" }]);
    expect(preferences.grouping).toEqual(["role"]);
    expect(warnings).toEqual([
      {
        code: PREFERENCES_WARNING_CODES.unknownColumn,
        subject: "nickname",
        message: 'Grid "users" has no column "nickname" any more, so its saved settings for it were dropped.',
      },
    ]);
  });

  it("drops an orphan filter with its own warning, and keeps the rest", () => {
    const saved = users({
      filters: [
        { columnId: "nickname", value: "ann" },
        { columnId: "role", value: ["admin"] },
      ],
    });

    const { preferences, warnings } = reconcileGridPreferences(saved, COLUMNS);

    expect(preferences.filters).toEqual([{ columnId: "role", value: ["admin"] }]);
    expect(warnings.map((warning) => warning.code)).toEqual([PREFERENCES_WARNING_CODES.orphanFilter]);
  });

  it("keeps what has nothing to do with columns as it was saved", () => {
    const saved = users({
      density: "compact",
      pageSize: 50,
      globalSearch: "ann",
      pivot: { version: 3, config: { rows: ["x"] } },
    });

    const { preferences } = reconcileGridPreferences(saved, COLUMNS);

    expect(preferences).toMatchObject({ density: "compact", pageSize: 50, globalSearch: "ann", pivot: { version: 3 } });
  });

  it("treats a column id such as __proto__ as only a key", () => {
    const saved = users({ columns: { ...USERS.columns, visibility: { constructor: false } } });

    const { preferences } = reconcileGridPreferences(saved, ["__proto__", "constructor"]);

    expect(preferences.columns.order).toEqual(["__proto__", "constructor"]);
    expect(preferences.columns.visibility).toEqual({ constructor: false });
    expect(Object.getPrototypeOf(preferences.columns.widths)).toBe(Object.prototype);
  });

  it("throws for duplicate current column ids, which would corrupt selection and editing", () => {
    expect(() => reconcileGridPreferences(USERS, ["name", "email", "name", "email", "name"])).toThrow(
      'Two columns have the id "name", "email".',
    );
    expect(() => reconcileGridPreferences(USERS, ["name", "name"])).toThrow(
      'Two columns have the id "name". Give each column its own id (or accessorKey).',
    );
  });
});

describe("reconcileGridPreferences properties", () => {
  const columnsArbitrary = fc.uniqueArray(columnIdArbitrary, { maxLength: 8 });

  it("never produces a duplicate or unknown column id, and orders every current column once", () => {
    fc.assert(
      fc.property(preferencesArbitrary, columnsArbitrary, (saved, columnIds) => {
        const { preferences } = reconcileGridPreferences(saved, columnIds);
        const known = new Set(columnIds);
        const { order, widths, visibility, pinning } = preferences.columns;
        const lists = [
          order,
          Object.keys(widths),
          Object.keys(visibility),
          [...pinning.start, ...pinning.end],
          preferences.sorting.map((sort) => sort.columnId),
          preferences.filters.map((filter) => filter.columnId),
          preferences.grouping,
        ];

        for (const list of lists) {
          expect(list.every((id) => known.has(id))).toBe(true);
          expect(new Set(list).size).toBe(list.length);
        }
        expect(order.toSorted()).toEqual(columnIds.toSorted());
        expect(GridPreferencesSchema.safeParse(preferences).success).toBe(true);
      }),
    );
  });

  it("is stable: reconciling again changes nothing and warns about nothing", () => {
    fc.assert(
      fc.property(preferencesArbitrary, columnsArbitrary, (saved, columnIds) => {
        const once = reconcileGridPreferences(saved, columnIds);
        const twice = reconcileGridPreferences(once.preferences, columnIds);

        expect(twice).toEqual({ preferences: once.preferences, warnings: [] });
      }),
    );
  });
});
