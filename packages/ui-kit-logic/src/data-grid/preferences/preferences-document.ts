// The versioned preferences document (spec §9): what a grid remembers about how one person laid it out. It is a
// value object: the schema enforces its invariants (ids are bounded, no column appears twice in a list, a column is
// pinned to one side only), so a document that breaks one cannot be built. Every field is JSON, with `null` for
// "nothing saved", so the stored text reads back as exactly the same document.

import { GridNullOrderSchema, GridSortDirectionSchema } from "@repo/contracts";
import { z } from "zod";

import { PreferencesFilterValueJsonSchema, PreferencesJsonSchema } from "./preferences-json";

/** The version this code writes. A document of an older version is migrated on read; a newer one is discarded. */
export const GRID_PREFERENCES_VERSION = 1;

/** The longest grid, user, view or column id the preferences accept. */
export const GRID_PREFERENCES_MAX_ID_LENGTH = 200;
/** The most columns any one list or map of the preferences may name. */
export const GRID_PREFERENCES_MAX_COLUMNS = 500;
/** The most sorted columns the preferences keep. */
export const GRID_PREFERENCES_MAX_SORTS = 50;
/** The most saved column filters the preferences keep. */
export const GRID_PREFERENCES_MAX_FILTERS = 200;
/** The longest saved global search. */
export const GRID_PREFERENCES_MAX_SEARCH_LENGTH = 1000;
/** The widest a saved column may be, in pixels. */
export const GRID_PREFERENCES_MAX_COLUMN_WIDTH = 10_000;
/** The largest saved page size. */
export const GRID_PREFERENCES_MAX_PAGE_SIZE = 10_000;

/** A grid, user, view or column id: non-empty and bounded. */
export const GridPreferencesIdSchema = z.string().min(1).max(GRID_PREFERENCES_MAX_ID_LENGTH);

/** How much room each row takes (answer 53). `default` was `comfortable` before Phase 0 answer 10. */
export const GridDensitySchema = z.enum(["compact", "default", "spacious"]);

/** One row density. */
export type GridDensity = z.output<typeof GridDensitySchema>;

/** The density a grid starts with when nothing is saved. */
export const DEFAULT_GRID_DENSITY: GridDensity = "default";

/** Whether no string in a list appears twice. */
function hasNoDuplicates(ids: readonly string[]): boolean {
  return new Set(ids).size === ids.length;
}

/** Whether a map of column ids names no more columns than the limit. */
function namesFewColumns(record: Readonly<Record<string, number | boolean>>): boolean {
  return Object.keys(record).length <= GRID_PREFERENCES_MAX_COLUMNS;
}

/** A list of distinct column ids. */
const ColumnIdListSchema = z
  .array(GridPreferencesIdSchema)
  .max(GRID_PREFERENCES_MAX_COLUMNS)
  .refine(hasNoDuplicates, { message: "A column appears twice" });

/** Columns pinned to the start and to the end. A column is pinned to one side at most. */
export const GridColumnPinningSchema = z
  .object({ start: ColumnIdListSchema, end: ColumnIdListSchema })
  .refine((pinning) => hasNoDuplicates([...pinning.start, ...pinning.end]), { message: "A column is pinned to both sides" });

/** Columns pinned to the start and to the end. */
export type GridColumnPinning = z.output<typeof GridColumnPinningSchema>;

/** The column layout: order, widths, visibility and pinning, by column id. */
export const GridColumnLayoutSchema = z.object({
  /** The saved order. Empty means the order the columns are defined in. */
  order: ColumnIdListSchema,
  /** Widths in pixels, by column id. A column missing here keeps its own width. */
  widths: z.record(GridPreferencesIdSchema, z.number().positive().max(GRID_PREFERENCES_MAX_COLUMN_WIDTH)).refine(namesFewColumns),
  /** Whether each column is shown, by id. A column missing here keeps its own default. */
  visibility: z.record(GridPreferencesIdSchema, z.boolean()).refine(namesFewColumns),
  pinning: GridColumnPinningSchema,
});

/** The column layout. */
export type GridColumnLayout = z.output<typeof GridColumnLayoutSchema>;

/**
 * One sorted column: its id, its direction, and where empty values go (`null`: the grid's default). The direction and
 * the null order are the wire contract's own (`GridSortSchema` in `@repo/contracts`), so a saved sort and a query sort
 * agree on both. The id stays a column id, because saved layouts predate the wire's field rules.
 */
export const SavedSortSchema = z.object({
  columnId: GridPreferencesIdSchema,
  direction: GridSortDirectionSchema,
  nulls: GridNullOrderSchema.nullable(),
});

/** One sorted column. */
export type SavedSort = z.output<typeof SavedSortSchema>;

/** The sort, most significant column first. A column is sorted once at most. */
export const SavedSortingSchema = z
  .array(SavedSortSchema)
  .max(GRID_PREFERENCES_MAX_SORTS)
  .refine((sorts) => hasNoDuplicates(sorts.map((sort) => sort.columnId)), { message: "A column is sorted twice" });

/**
 * One saved column filter: the column and its filter value. The value is bounded JSON, because each filter kind
 * (text, range, set, date, the filter builder's tree) owns its own value shape; the filter module validates it when the
 * filter is applied.
 */
export const SavedFilterSchema = z.object({ columnId: GridPreferencesIdSchema, value: PreferencesFilterValueJsonSchema });

/** One saved column filter. */
export type SavedFilter = z.output<typeof SavedFilterSchema>;

/** The saved column filters. A column has one filter at most. */
export const SavedFiltersSchema = z
  .array(SavedFilterSchema)
  .max(GRID_PREFERENCES_MAX_FILTERS)
  .refine((filters) => hasNoDuplicates(filters.map((filter) => filter.columnId)), { message: "A column is filtered twice" });

/**
 * The pivot module's own configuration: opaque here, versioned by that module. The preferences only keep it; the pivot
 * module migrates and validates `config` against its `version` when it reads it.
 */
export const SavedPivotSchema = z.object({ version: z.number().int().positive(), config: PreferencesJsonSchema });

/** The pivot module's saved configuration. */
export type SavedPivot = z.output<typeof SavedPivotSchema>;

/** The current preferences document, version 1. */
export const GridPreferencesSchema = z.object({
  version: z.literal(GRID_PREFERENCES_VERSION),
  /** The grid these preferences belong to. */
  gridId: GridPreferencesIdSchema,
  /** Whose preferences these are, once there are users (#41). `null` for the one local person. */
  userId: GridPreferencesIdSchema.nullable(),
  /** The saved view these preferences started from, if any. */
  viewId: GridPreferencesIdSchema.nullable(),
  columns: GridColumnLayoutSchema,
  /** The chosen density, or `null` for the grid's own. */
  density: GridDensitySchema.nullable(),
  /** The chosen page size, or `null` for the grid's own. */
  pageSize: z.number().int().positive().max(GRID_PREFERENCES_MAX_PAGE_SIZE).nullable(),
  sorting: SavedSortingSchema,
  filters: SavedFiltersSchema,
  /** The saved global search; empty for none. */
  globalSearch: z.string().max(GRID_PREFERENCES_MAX_SEARCH_LENGTH),
  /** The grouped columns, outermost first. */
  grouping: ColumnIdListSchema,
  /** The pivot module's configuration, or `null` when there is none. */
  pivot: SavedPivotSchema.nullable(),
});

/** One grid's saved preferences. */
export type GridPreferences = z.output<typeof GridPreferencesSchema>;

/** Which grid, and whose, a preferences document belongs to. */
export interface GridPreferencesScope {
  readonly gridId: string;
  /** The signed-in person, once there are users (#41). Omitted or `null` for the one local person. */
  readonly userId?: string | null;
}

/** The preferences of a grid nobody has changed: nothing saved, every column as it is defined. */
export function createDefaultGridPreferences(scope: GridPreferencesScope): GridPreferences {
  return {
    version: GRID_PREFERENCES_VERSION,
    gridId: scope.gridId,
    userId: scope.userId ?? null,
    viewId: null,
    columns: { order: [], widths: {}, visibility: {}, pinning: { start: [], end: [] } },
    density: null,
    pageSize: null,
    sorting: [],
    filters: [],
    globalSearch: "",
    grouping: [],
    pivot: null,
  };
}
