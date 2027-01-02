// fast-check arbitraries of the preferences documents, shared by the property tests of the codec, the migrations,
// the reconciliation and the saved views.

import * as fc from "fast-check";

import {
  GRID_PREFERENCES_VERSION,
  type GridColumnLayout,
  type GridPreferences,
  type SavedFilter,
  type SavedSort,
} from "../../src/data-grid/preferences/preferences-document";
import type { PreferencesJsonValue } from "../../src/data-grid/preferences/preferences-json";

/** Column ids from a small pool, so lists overlap with a grid's current columns often enough to matter. */
export const columnIdArbitrary: fc.Arbitrary<string> = fc.oneof(
  fc.constantFrom("id", "name", "email", "status", "amount", "createdAt", "__proto__", "constructor"),
  fc.string({ minLength: 1, maxLength: 12 }),
);

/** A small JSON value, as a saved filter or a pivot configuration holds. */
export const jsonValueArbitrary: fc.Arbitrary<PreferencesJsonValue> = fc.jsonValue({ maxDepth: 3 }).map(
  // Through JSON text, as a store would keep it; Zod drops a `__proto__` key, so the arbitrary leaves it out.
  (value): PreferencesJsonValue => JSON.parse(JSON.stringify(value, (key, item) => (key === "__proto__" ? undefined : item))),
);

const sortArbitrary: fc.Arbitrary<SavedSort> = fc.record({
  columnId: columnIdArbitrary,
  direction: fc.constantFrom("asc", "desc"),
  nulls: fc.constantFrom("first", "last", null),
});

const filterArbitrary: fc.Arbitrary<SavedFilter> = fc.record({ columnId: columnIdArbitrary, value: jsonValueArbitrary });

/** A record of column ids built from distinct entries, so `__proto__` is a key like any other. */
function columnRecord<TValue>(value: fc.Arbitrary<TValue>): fc.Arbitrary<Record<string, TValue>> {
  return fc
    .uniqueArray(
      fc.tuple(
        columnIdArbitrary.filter((id) => id !== "__proto__"),
        value,
      ),
      {
        selector: ([id]) => id,
        maxLength: 6,
      },
    )
    .map((entries): Record<string, TValue> => Object.fromEntries(entries));
}

const layoutArbitrary: fc.Arbitrary<GridColumnLayout> = fc
  .record({
    order: fc.uniqueArray(columnIdArbitrary, { maxLength: 8 }),
    widths: columnRecord(fc.integer({ min: 1, max: 2000 })),
    visibility: columnRecord(fc.boolean()),
    pinned: fc.uniqueArray(columnIdArbitrary, { maxLength: 4 }),
    split: fc.nat({ max: 4 }),
  })
  .map(({ order, widths, visibility, pinned, split }): GridColumnLayout => ({
    order,
    widths,
    visibility,
    pinning: { start: pinned.slice(0, split), end: pinned.slice(split) },
  }));

/** Any valid current preferences document of the grid `users`. */
export const preferencesArbitrary: fc.Arbitrary<GridPreferences> = fc.record({
  version: fc.constant(GRID_PREFERENCES_VERSION),
  gridId: fc.constant("users"),
  userId: fc.option(fc.string({ minLength: 1, maxLength: 8 }), { nil: null }),
  viewId: fc.option(fc.string({ minLength: 1, maxLength: 8 }), { nil: null }),
  columns: layoutArbitrary,
  density: fc.constantFrom("compact", "default", "spacious", null),
  pageSize: fc.option(fc.integer({ min: 1, max: 500 }), { nil: null }),
  sorting: fc.uniqueArray(sortArbitrary, { selector: (sort) => sort.columnId, maxLength: 4 }),
  filters: fc.uniqueArray(filterArbitrary, { selector: (filter) => filter.columnId, maxLength: 4 }),
  globalSearch: fc.string({ maxLength: 20 }),
  grouping: fc.uniqueArray(columnIdArbitrary, { maxLength: 3 }),
  pivot: fc.option(fc.record({ version: fc.integer({ min: 1, max: 5 }), config: jsonValueArbitrary }), { nil: null }),
});
