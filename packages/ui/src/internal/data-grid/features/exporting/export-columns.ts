// The columns an export may write, read from the table (spec do 23): only the grid's own data columns, which are the
// columns the person may see, since a column whose `meta.access` hides it never reaches the table. A column without
// an accessor (a selection tick, a row menu) holds no data and is left out. Each keeps whether it is shown, so
// "shown columns" and "every column you may see" differ only by the hidden ones. A column's value type comes from the
// consumer's hint or, without one, from the values on screen; a date column (epoch milliseconds) is written as text in
// the viewer's zone when the person asks for the values as shown.

import {
  type CellInput,
  type ColumnValueType,
  type DocumentValue,
  defaultValueText,
  type ExportColumnDefinition,
} from "@repo/ui-kit-logic";
import type { GridTableFeatures } from "@repo/ui/internal/data-grid";
import { isText } from "@repo/ui/lib/core/guards";
import type { Column, RowData, Table } from "@tanstack/react-table";
import { z } from "zod";

/** What a consumer says about one column's export. */
export interface ExportColumnHint {
  /** The value type; read from the values when left out. A `date` column holds epoch milliseconds. */
  readonly type?: ColumnValueType;
  /** The text of a value when the person asks for the values as shown. */
  readonly format?: (value: DocumentValue) => string;
  /** A width hint in characters. */
  readonly widthHint?: number;
}

/** How the columns are read. */
export interface ExportColumnsOptions<TData extends RowData> {
  /** Hints by column id. */
  readonly hints?: Readonly<Record<string, ExportColumnHint>>;
  /** Rows to read the value types from, such as the page on screen. */
  readonly sample: readonly TData[];
  /** The viewer's locale and zone, for dates written as shown. */
  readonly locale: string;
  readonly timeZone: string;
}

const ScalarSchema = z.union([z.string(), z.number(), z.boolean(), z.null(), z.undefined()]);
const DateSchema = z.date().transform((date: Date): number => date.getTime());
const ListSchema = z.array(z.union([z.string(), z.number(), z.boolean()])).transform((items): string => items.join(", "));
const CellSchema = z.union([ScalarSchema, DateSchema, ListSchema]);

/** A cell's value as an export reads it: scalars as they are, a `Date` as epoch milliseconds, a list as text. */
export function exportCellInput<TValue>(value: TValue): CellInput {
  const parsed = CellSchema.safeParse(value);
  return parsed.success ? parsed.data : undefined;
}

/** The value type the sample's values share: number or boolean when every value is one, text otherwise. */
function sampledType(values: readonly CellInput[]): ColumnValueType {
  const present = values.filter((value: CellInput): boolean => value !== null && value !== undefined && value !== "");
  if (present.length === 0) return "text";
  if (present.every((value: CellInput): boolean => z.number().safeParse(value).success)) return "number";
  if (present.every((value: CellInput): boolean => z.boolean().safeParse(value).success)) return "boolean";
  return "text";
}

/** A column's name in words: `meta.label`, a text header, or its id. */
function headerOf<TData extends RowData>(column: Column<GridTableFeatures, TData>): string {
  const { header, meta } = column.columnDef;
  return meta?.label ?? (isText(header) ? header : column.id);
}

/** The default text of a value: a date in the viewer's locale and zone, anything else as the document writes it. */
function defaultFormat(type: ColumnValueType, locale: string, timeZone: string): ((value: DocumentValue) => string) | undefined {
  if (type !== "date") return undefined;
  const text = new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short", timeZone });
  return (value: DocumentValue): string => (value.kind === "date" ? text.format(value.epochMs) : defaultValueText(value));
}

/** The export definitions of the table's data columns, each permitted, each with whether it is shown. */
export function exportColumnsOf<TData extends RowData>(
  table: Table<GridTableFeatures, TData>,
  options: ExportColumnsOptions<TData>,
): readonly ExportColumnDefinition<TData>[] {
  const visibility = Object.keys(table.options.features).includes("columnVisibilityFeature");
  // A Map, so a column id such as `constructor` finds no inherited value.
  const hints = new Map(Object.entries(options.hints ?? {}));
  return table.getAllLeafColumns().flatMap((column: Column<GridTableFeatures, TData>): ExportColumnDefinition<TData>[] => {
    const read = column.accessorFn;
    if (read === undefined) return [];
    const value = (row: TData): CellInput => exportCellInput(read(row, 0));
    const hint = hints.get(column.id);
    const type = hint?.type ?? sampledType(options.sample.map(value));
    const format = hint?.format ?? defaultFormat(type, options.locale, options.timeZone);
    return [
      {
        id: column.id,
        header: headerOf(column),
        type,
        value,
        ...(format === undefined ? {} : { format: (cell: DocumentValue): string => format(cell) }),
        visible: visibility ? column.getIsVisible() : true,
        exportable: true,
        ...(hint?.widthHint === undefined ? {} : { widthHint: hint.widthHint }),
      },
    ];
  });
}
