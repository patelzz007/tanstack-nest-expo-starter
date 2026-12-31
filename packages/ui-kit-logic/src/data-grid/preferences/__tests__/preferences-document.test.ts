import * as fc from "fast-check";
import { describe, expect, it } from "vite-plus/test";

import { preferencesArbitrary } from "../../../../test/data-grid/preferences-arbitraries";
import {
  createDefaultGridPreferences,
  DEFAULT_GRID_DENSITY,
  GRID_PREFERENCES_MAX_COLUMNS,
  GridDensitySchema,
  GridPreferencesSchema,
  type GridPreferences,
} from "../preferences-document";
import { PREFERENCES_JSON_MAX_DEPTH, PREFERENCES_JSON_MAX_ENTRIES, PreferencesJsonSchema } from "../preferences-json";

const USERS = createDefaultGridPreferences({ gridId: "users" });

/** The `users` defaults with some fields changed. */
function users(changes: Partial<GridPreferences>): GridPreferences {
  return { ...USERS, ...changes };
}

describe("createDefaultGridPreferences", () => {
  it("saves nothing: every column as defined, the grid's own density and page size", () => {
    expect(USERS).toEqual({
      version: 1,
      gridId: "users",
      userId: null,
      viewId: null,
      columns: { order: [], widths: {}, visibility: {}, pinning: { start: [], end: [] } },
      density: null,
      pageSize: null,
      sorting: [],
      filters: [],
      globalSearch: "",
      grouping: [],
      pivot: null,
    });
    expect(GridPreferencesSchema.parse(USERS)).toEqual(USERS);
  });

  it("belongs to the person it is made for", () => {
    expect(createDefaultGridPreferences({ gridId: "users", userId: "u-1" }).userId).toBe("u-1");
  });
});

describe("GridDensitySchema", () => {
  it("keeps the three densities, with default in place of comfortable", () => {
    expect(GridDensitySchema.options).toEqual(["compact", "default", "spacious"]);
    expect(DEFAULT_GRID_DENSITY).toBe("default");
    expect(GridDensitySchema.safeParse("comfortable").success).toBe(false);
  });
});

describe("GridPreferencesSchema", () => {
  it("accepts every document the arbitrary builds", () => {
    fc.assert(
      fc.property(preferencesArbitrary, (preferences) => {
        expect(GridPreferencesSchema.safeParse(preferences).success).toBe(true);
      }),
    );
  });

  it.each([
    ["a column twice in the order", users({ columns: { ...USERS.columns, order: ["a", "a"] } })],
    ["a column pinned to both sides", users({ columns: { ...USERS.columns, pinning: { start: ["a"], end: ["a"] } } })],
    ["a column pinned twice to one side", users({ columns: { ...USERS.columns, pinning: { start: ["a", "a"], end: [] } } })],
    [
      "a column sorted twice",
      users({
        sorting: [
          { columnId: "a", direction: "asc", nulls: null },
          { columnId: "a", direction: "desc", nulls: null },
        ],
      }),
    ],
    [
      "a column filtered twice",
      users({
        filters: [
          { columnId: "a", value: "x" },
          { columnId: "a", value: "y" },
        ],
      }),
    ],
    ["a column grouped twice", users({ grouping: ["a", "a"] })],
    ["an empty column id", users({ grouping: [""] })],
    ["a negative width", users({ columns: { ...USERS.columns, widths: { a: -1 } } })],
    ["a page size of zero", users({ pageSize: 0 })],
    ["an empty grid id", users({ gridId: "" })],
    ["a pivot of version zero", users({ pivot: { version: 0, config: {} } })],
    [
      "more widths than columns allowed",
      users({
        columns: {
          ...USERS.columns,
          widths: Object.fromEntries(Array.from({ length: GRID_PREFERENCES_MAX_COLUMNS + 1 }, (_, index) => [`c${index}`, 100])),
        },
      }),
    ],
    [
      "more visibility entries than columns allowed",
      users({
        columns: {
          ...USERS.columns,
          visibility: Object.fromEntries(
            Array.from({ length: GRID_PREFERENCES_MAX_COLUMNS + 1 }, (_, index) => [`c${index}`, true]),
          ),
        },
      }),
    ],
  ])("refuses %s", (_name, preferences) => {
    expect(GridPreferencesSchema.safeParse(preferences).success).toBe(false);
  });
});

describe("PreferencesJsonSchema", () => {
  /** A list nested `depth` levels deep around a number. */
  function nested(depth: number): string {
    return `${"[".repeat(depth)}1${"]".repeat(depth)}`;
  }

  it("accepts JSON up to its depth, and refuses deeper", () => {
    expect(PreferencesJsonSchema.safeParse(JSON.parse(nested(PREFERENCES_JSON_MAX_DEPTH))).success).toBe(true);
    expect(PreferencesJsonSchema.safeParse(JSON.parse(nested(PREFERENCES_JSON_MAX_DEPTH + 1))).success).toBe(false);
  });

  it("refuses an object with too many keys", () => {
    const wide = Object.fromEntries(Array.from({ length: PREFERENCES_JSON_MAX_ENTRIES + 1 }, (_, index) => [`k${index}`, 1]));

    expect(PreferencesJsonSchema.safeParse({ a: 1 }).success).toBe(true);
    expect(PreferencesJsonSchema.safeParse(wide).success).toBe(false);
  });

  it("drops a __proto__ key, so a stored value never changes an object's prototype", () => {
    const parsed = PreferencesJsonSchema.parse(JSON.parse('{"__proto__": {"polluted": true}, "a": 1}'));

    expect(parsed).toEqual({ a: 1 });
    expect(Object.getPrototypeOf(parsed)).toBe(Object.prototype);
  });
});
