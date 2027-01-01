import type { GridAnalyticsRequest, GridAnalyticsResult } from "@repo/contracts";
// The allow-list of rows stored as JSON records, built from the fields that describe them (the showcase datasets' own
// description, `ShowcaseField` in @repo/contracts): each listed field read from a row only when its value is of the
// field's kind, so a value of another kind counts as empty. Empty text, and a list with no text in it, count as empty
// too. Only the listed fields reach a query; a name from a request never reads a row.
import { z } from "zod";

import {
  defineGridCatalog,
  type GridCatalog,
  type GridFieldKind,
  type GridFieldSpec,
  type GridMeasureKind,
  type GridScalar,
} from "./grid-catalog.js";
import { analyseGroups } from "./grid-groups.js";
import { analysePivot } from "./grid-pivot.js";

/** A value in a record, as JSON. */
export type RecordJson = string | number | boolean | null | RecordJson[] | { [key: string]: RecordJson };

/** A stored record: field names to values. */
export type GridRecord = Record<string, RecordJson>;

/** What a record catalog needs to know of one field. */
export interface RecordField {
  readonly name: string;
  readonly kind: GridFieldKind;
  readonly sortable: boolean;
  readonly searchable: boolean;
  readonly groupable: boolean;
  readonly measure: GridMeasureKind | null;
}

/** Any list of JSON values, of which a multi field keeps the texts. */
const ListSchema = z.array(z.json());

/** The text of a calendar day: four digits of the year, two of the month and two of the day. */
const CALENDAR_DAY = /^\d{4}-(?:0[1-9]|1[0-2])-(?:0[1-9]|[12]\d|3[01])$/u;

/** Whether a value is text that is not empty. */
function isFilledText(value: RecordJson | undefined): value is string {
  return value === String(value) && value !== "";
}

/** The texts of a stored list, in their order; none for a value that is not a list. Other values in it are skipped. */
function textsOf(value: RecordJson | undefined): readonly string[] {
  const list = ListSchema.safeParse(value);
  return list.success ? list.data.filter(isFilledText) : [];
}

/** A stored value as the field's kind reads it, or `null`. A multi field reads as its texts, joined as an export writes them. */
function scalarOf(kind: GridFieldKind, value: RecordJson | undefined): GridScalar {
  switch (kind) {
    case "text":
      return isFilledText(value) ? value : null;
    case "date":
      return isFilledText(value) && CALENDAR_DAY.test(value) ? value : null;
    case "number":
    case "instant":
      return value === Number(value) && Number.isFinite(value) ? value : null;
    case "boolean":
      return value === true || value === false ? value : null;
    case "multi": {
      const texts = textsOf(value);
      return texts.length === 0 ? null : texts.join(", ");
    }
  }
}

/**
 * One field of the catalog. Any field but the id may read as empty, whatever the stored rows hold, because a value of
 * another kind reads so: so a grid may ask for the empty ones of any field, and "is not" also finds them.
 */
function specOf(field: RecordField, rowId: string): GridFieldSpec<GridRecord> {
  const { name, kind, sortable, groupable, measure } = field;
  const nullable = name !== rowId;
  // A row's own field only: `Object.hasOwn` keeps a name like `toString` from reading the prototype.
  const stored = (row: GridRecord): RecordJson | undefined => (Object.hasOwn(row, name) ? row[name] : undefined);
  const read = (row: GridRecord): GridScalar => scalarOf(kind, stored(row));
  const base = { name, kind, nullable, sortable, groupable, read };
  const list = kind === "multi" ? { readList: (row: GridRecord): readonly string[] => textsOf(stored(row)) } : {};
  return measure === null ? { ...base, ...list } : { ...base, ...list, measure };
}

/**
 * The catalog of records described by `fields`, whose id is `rowId`, and of tree rows whose parent id is `parentField`.
 * The global search looks in its searchable text and list fields.
 */
export function recordCatalog(
  fields: readonly RecordField[],
  rowId: string,
  parentField: string | null = null,
): GridCatalog<GridRecord> {
  return defineGridCatalog<GridRecord>(
    fields.map((field: RecordField): GridFieldSpec<GridRecord> => specOf(field, rowId)),
    {
      search: fields
        .filter(({ searchable, kind }: RecordField): boolean => searchable && (kind === "text" || kind === "multi"))
        .map(({ name }: RecordField): string => name),
      id: rowId,
      parent: parentField,
    },
  );
}

/** The matching rows grouped and aggregated, or pivoted, as the request asks: the one analytics answer of every grid. */
export function analyseRows<TRow>(
  rows: readonly TRow[],
  catalog: GridCatalog<TRow>,
  request: GridAnalyticsRequest,
): GridAnalyticsResult<TRow> {
  return request.kind === "groups" ? analyseGroups(rows, catalog, request) : analysePivot(rows, catalog, request);
}
