// Column helpers for the DataTable (spec §5.4 "column templates", "computed columns", "dynamic columns", "column
// metadata", "column permissions"). `createDataTableColumnHelper<TData>()` is TanStack's column helper for the grid's
// features (`accessor`, `display`, `group`, `columns`, with each column's value type inferred), plus:
// - `computed`: a read-only column whose value is derived from the row, so it sorts and filters like any other;
// - `template`: a display column drawn by a render function of the row;
// - `dynamic`: columns built at run time from field descriptions (`{ id, label, kind }`), such as a server's schema.
// `withAccess` marks the columns a person may not see as hidden, which the engine leaves out.

import { gridWarning, type GridWarnings } from "@repo/ui-kit-logic";
import { DataTableDateText } from "@repo/ui/components/data-table/columns/data-table-date-text";
import { isBooleanValue, isNumberValue, isText } from "@repo/ui/lib/core/guards";
import { createColumnHelper, type ColumnHelper, type RowData } from "@tanstack/react-table";
import type * as React from "react";
import { z } from "zod";

import type { GridColumnDef, GridColumnMeta, GridTableFeatures } from "../../grid-types";
import { GRID_COLUMN_MAX_DEPTH, gridColumnDefId, isGridGroupColumnDef } from "./column-defs";

declare module "../../grid-types" {
  interface GridColumnMeta {
    /** The column's value is derived, never stored: an editing feature must not edit it. */
    readonly readOnly?: boolean;
  }
}

/** What a computed column's value may be. */
export type GridComputedValue = string | number | bigint | boolean | Date | null | undefined;

/** A computed column: its header and how its value comes from the row. */
export interface GridComputedColumn<TData extends RowData, TValue extends GridComputedValue> {
  readonly header: string;
  readonly compute: (row: TData) => TValue;
  /** How the value is shown; the value as text by default. */
  readonly render?: (value: TValue, row: TData) => React.ReactNode;
  readonly meta?: GridColumnMeta;
}

/** A template column: its header and how a row is drawn in it. */
export interface GridTemplateColumn<TData extends RowData> {
  readonly header: string;
  readonly render: (row: TData) => React.ReactNode;
  readonly meta?: GridColumnMeta;
}

/** The kinds of value a dynamic column holds. */
export type GridDynamicKind = "text" | "number" | "date" | "boolean";

/** One field of a dynamic column set, as a server or a configuration describes it. */
export interface GridDynamicField {
  readonly id: string;
  readonly label: string;
  readonly kind: GridDynamicKind;
}

/** A dynamic field's value in a row: dates are epoch milliseconds. */
export type GridDynamicValue = string | number | boolean | null | undefined;

/** How dynamic columns write their values. */
export interface GridDynamicOptions {
  /** The language numbers are written in, the same on the server and in the browser; `en` by default. */
  readonly locale?: string;
  /** The time zone dates are written in, once in the browser; the viewer's by default. */
  readonly timeZone?: string;
  /** The words for true and false. */
  readonly labels?: { readonly yes: string; readonly no: string };
  /** Where a field description that cannot be used is reported; it is left out either way. */
  readonly warnings?: GridWarnings;
}

/** TanStack's column helper for the grid, with computed, template and dynamic columns. */
export interface DataTableColumnHelper<TData extends RowData> extends ColumnHelper<GridTableFeatures, TData> {
  computed: <TValue extends GridComputedValue>(id: string, column: GridComputedColumn<TData, TValue>) => GridColumnDef<TData>;
  template: (id: string, column: GridTemplateColumn<TData>) => GridColumnDef<TData>;
  dynamic: (
    fields: readonly GridDynamicField[],
    read: (row: TData, fieldId: string) => GridDynamicValue,
    options?: GridDynamicOptions,
  ) => readonly GridColumnDef<TData>[];
}

const GridDynamicFieldSchema = z.object({
  id: z.string().trim().min(1),
  label: z.string(),
  kind: z.enum(["text", "number", "date", "boolean"]),
});

/** The largest distance from the epoch a JavaScript date can hold, in milliseconds. */
const MAX_EPOCH_MS = 8.64e15;

/** A computed value as text: empty for no value, ISO 8601 for a date. */
function computedText(value: GridComputedValue): string {
  if (value === null || value === undefined) return "";
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? "" : value.toISOString();
  return String(value);
}

/** A dynamic value's cell for its field's kind; a value of another kind is shown as empty. */
function dynamicCell(kind: GridDynamicKind, value: GridDynamicValue, options: GridDynamicOptions): React.ReactNode {
  if (kind === "text") return isText(value) ? value : isNumberValue(value) ? String(value) : "";
  if (kind === "boolean")
    return isBooleanValue(value) ? (value ? (options.labels?.yes ?? "Yes") : (options.labels?.no ?? "No")) : "";
  if (!isNumberValue(value) || !Number.isFinite(value)) return "";
  if (kind === "number") return new Intl.NumberFormat(options.locale ?? "en").format(value);
  return Math.abs(value) > MAX_EPOCH_MS ? (
    ""
  ) : (
    <DataTableDateText value={value} {...(options.timeZone === undefined ? {} : { timeZone: options.timeZone })} />
  );
}

/** The dynamic fields that can be used, each bad one reported. */
function usableFields(fields: readonly GridDynamicField[], warnings: GridWarnings | undefined): readonly GridDynamicField[] {
  return fields.flatMap((field: GridDynamicField, index: number): readonly GridDynamicField[] => {
    const parsed = GridDynamicFieldSchema.safeParse(field);
    if (parsed.success) return [parsed.data];
    warnings?.warn(
      gridWarning("invalid-option", `dynamic[${String(index)}]`, "A dynamic column needs an id, a label and a kind."),
    );
    return [];
  });
}

/** The grid's column helper for rows of `TData`. */
export function createDataTableColumnHelper<TData extends RowData>(): DataTableColumnHelper<TData> {
  const helper = createColumnHelper<GridTableFeatures, TData>();
  return {
    ...helper,
    computed: <TValue extends GridComputedValue>(id: string, column: GridComputedColumn<TData, TValue>): GridColumnDef<TData> =>
      // Written as a plain definition: TanStack's accessor types a column by its value, which a generic row type
      // cannot widen back to the grid's column type.
      ({
        id,
        accessorFn: (row: TData): TValue => column.compute(row),
        header: column.header,
        meta: { label: column.header, ...column.meta, readOnly: true },
        cell: (info) => {
          const value = info.getValue<TValue>();
          return column.render === undefined ? computedText(value) : column.render(value, info.row.original);
        },
      }),
    template: (id: string, column: GridTemplateColumn<TData>): GridColumnDef<TData> =>
      helper.display({
        id,
        header: column.header,
        enableSorting: false,
        meta: { label: column.header, ...column.meta },
        cell: (info) => column.render(info.row.original),
      }),
    dynamic: (
      fields: readonly GridDynamicField[],
      read: (row: TData, fieldId: string) => GridDynamicValue,
      options: GridDynamicOptions = {},
    ): readonly GridColumnDef<TData>[] =>
      usableFields(fields, options.warnings).map((field: GridDynamicField): GridColumnDef<TData> => ({
        id: field.id,
        accessorFn: (row: TData): GridDynamicValue => read(row, field.id),
        header: field.label,
        meta: { label: field.label, ...(field.kind === "number" ? { align: "end" } : {}) },
        cell: (info) => dynamicCell(field.kind, info.getValue<GridDynamicValue>(), options),
      })),
  };
}

/**
 * A dynamic row's value for a field, read from its own properties only, so a field id such as `__proto__` or
 * `constructor` reads nothing inherited. Pass it to `dynamic` when the rows are plain records.
 */
export function readDynamicField(row: Readonly<Record<string, GridDynamicValue>>, fieldId: string): GridDynamicValue {
  return Object.hasOwn(row, fieldId) ? row[fieldId] : undefined;
}

/** The columns with their `meta.access` set, at `depth` levels of groups. */
function accessOf<TData extends RowData>(
  columns: readonly GridColumnDef<TData>[],
  canSee: (columnId: string) => boolean,
  depth: number,
): readonly GridColumnDef<TData>[] {
  return columns.map((column: GridColumnDef<TData>): GridColumnDef<TData> => {
    const id = gridColumnDefId(column);
    const own = canSee(id);
    if (!isGridGroupColumnDef(column) || depth >= GRID_COLUMN_MAX_DEPTH) {
      return { ...column, meta: { ...column.meta, access: own ? "visible" : "hidden" } };
    }
    // The engine leaves out hidden columns at the top level; inside a group they are left out here.
    const children = accessOf(column.columns, canSee, depth + 1).filter(
      (child: GridColumnDef<TData>): boolean => child.meta?.access !== "hidden",
    );
    const visible = own && children.length > 0;
    return { ...column, columns: children, meta: { ...column.meta, access: visible ? "visible" : "hidden" } };
  });
}

/**
 * The columns with each one's `meta.access` set from `canSee(columnId)`: a column the person may not see is marked
 * hidden, and the grid leaves it out of the table and its menus; a group with no column left is hidden too.
 *
 * This is presentation only, never a security boundary (spec §5.4): the data is already in the browser. The server
 * must still refuse to send data the person may not read, and refuse to change it.
 */
export function withAccess<TData extends RowData>(
  columns: readonly GridColumnDef<TData>[],
  canSee: (columnId: string) => boolean,
): readonly GridColumnDef<TData>[] {
  return accessOf(columns, canSee, 0);
}
