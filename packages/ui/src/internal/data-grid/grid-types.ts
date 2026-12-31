// The data grid's shared types, with no imports of the engine's modules, so every module can use them without a cycle.

import type { ColumnDef, Row, RowData, TableFeatures, TableOptions } from "@tanstack/react-table";

/** Where a column's empty values go when it is sorted. */
export type GridNullOrder = "first" | "last";

/** What every column may say about itself; features read the parts they need. */
export interface GridColumnMeta {
  /** The column's name in menus, exports and the accessible name of its header, when the header is not text. */
  readonly label?: string;
  /** Where the column's text sits; numbers sit at the end. */
  readonly align?: "start" | "center" | "end";
  /** Where this column's empty values go when sorted; the sorting feature's default otherwise. */
  readonly nulls?: GridNullOrder;
  /**
   * Who may see the column. Presentation only, never a security boundary: the server must still refuse data the
   * person may not read. `hidden` leaves the column out of the table and its menus.
   */
  readonly access?: "visible" | "hidden";
  /** Text a screen reader hears after the header's name, such as the unit. */
  readonly description?: string;
}

/** TanStack's feature set with the grid's column metadata. Every feature part is optional, as in TanStack. */
export interface GridTableFeatures extends TableFeatures {
  columnMeta: GridColumnMeta;
}

/**
 * The configuration each built-in feature carries, by feature id. A feature module adds its own key by declaration
 * merging (`declare module`), so this file never lists the features. The engine merges the active features' parts;
 * a key is present exactly when its feature is on.
 */
export interface GridFeatureConfig {
  /** A marker that keeps the interface non-empty; no feature sets it. */
  readonly __grid?: true;
}

/**
 * TanStack options a feature may set. They do not mention the row type, so a feature stays independent of it; the
 * engine adds the options that do (the row id, the sub-rows).
 */
export interface GridTableOptionsPart {
  readonly enableMultiSort?: boolean;
  readonly maxMultiSortColCount?: number;
  readonly enableSortingRemoval?: boolean;
  readonly enableMultiRemove?: boolean;
  readonly sortDescFirst?: boolean;
  readonly enableColumnResizing?: boolean;
  readonly columnResizeMode?: "onChange" | "onEnd";
  readonly columnResizeDirection?: "ltr" | "rtl";
  readonly enableColumnPinning?: boolean;
  readonly enableRowPinning?: boolean;
  readonly keepPinnedRows?: boolean;
  readonly enableRowSelection?: boolean | (<TData extends RowData>(row: Row<GridTableFeatures, TData>) => boolean);
  readonly enableMultiRowSelection?: boolean;
  readonly enableSubRowSelection?: boolean;
  readonly enableExpanding?: boolean;
  /** Whether a row can expand when it has no sub-rows, such as for a detail panel. */
  readonly getRowCanExpand?: <TData extends RowData>(row: Row<GridTableFeatures, TData>) => boolean;
  readonly paginateExpandedRows?: boolean;
  readonly filterFromLeafRows?: boolean;
  readonly enableHiding?: boolean;
}

/** A column definition of the grid. */
export type GridColumnDef<TData extends RowData> = ColumnDef<GridTableFeatures, TData>;

/** Defaults every column of a grid takes, for the grid's row type. */
export type GridColumnDefaults<TData extends RowData> = NonNullable<TableOptions<GridTableFeatures, TData>["defaultColumn"]>;

/** Builds a feature's column defaults for any row type. */
export type GridColumnDefaultsSlot = <TData extends RowData>() => GridColumnDefaults<TData>;

/**
 * Changes the consumer's columns before the table sees them, such as hiding a collapsed group's columns. It reads only
 * the collapsed groups, so the columns are rebuilt when those change and not on every render.
 */
export type GridColumnsTransform = <TData extends RowData>(
  columns: readonly GridColumnDef<TData>[],
  collapsedGroups: readonly string[],
) => readonly GridColumnDef<TData>[];
