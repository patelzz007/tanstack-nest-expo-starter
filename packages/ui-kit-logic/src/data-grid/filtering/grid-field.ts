// The fields a grid queries (#51, spec §5.3): what each column holds, how to read it from a row, and what it allows. The
// catalogue is the client's `GridFieldPolicies` (from `@repo/contracts`), so the client and a server check a query
// against the same rules. Duplicate ids throw, because they would corrupt selection and editing; anything else that
// cannot be used is left out with a warning (ADR-0039).

import { foldGridText, type GridFieldKind, type GridFieldPolicies, type GridFieldPolicy, GridFieldSchema } from "@repo/contracts";
import { z } from "zod";

import type { GridWarnings } from "../ports/grid-ports";
import { gridWarning } from "../types/grid-warning";

/** What a row may hold in a field, before it is read as the field's kind. An instant may come as a `Date`. */
export type GridCellInput = string | number | boolean | Date | null | undefined | readonly (string | number)[];

/** One choice of an enum or multi-select field: the value the data holds and the label a person reads. */
export interface GridFieldOption {
  readonly value: string | number;
  readonly label: string;
}

/** A field as a consumer describes it. Unset flags take the kind's default (`gridFieldDefaults`). */
export interface GridFieldDefinition<TRow> {
  /** The column id, as the wire carries it (`GridFieldSchema`). */
  readonly id: string;
  readonly kind: GridFieldKind;
  /** The column's name, which filter chips show. */
  readonly label: string;
  /** Reads the field from a row. Return epoch milliseconds (or a `Date`) for an instant, `YYYY-MM-DD` for a date. */
  readonly read: (row: TRow) => GridCellInput;
  readonly filterable?: boolean;
  readonly sortable?: boolean;
  readonly searchable?: boolean;
  /** The choices of an enum or multi-select field, in the order a picker lists them. */
  readonly options?: readonly GridFieldOption[];
  /** The id of a comparator in the sort's registry, in place of the kind's own order. */
  readonly comparator?: string;
}

/** A field with every flag decided. */
export interface GridCatalogField<TRow> extends GridFieldPolicy {
  readonly id: string;
  readonly label: string;
  readonly read: (row: TRow) => GridCellInput;
  readonly options: readonly GridFieldOption[];
  readonly comparator: string | null;
}

/** The fields of one grid, by id. */
export interface GridFieldCatalog<TRow> {
  /** The usable fields, in the order given. */
  readonly fields: readonly GridCatalogField<TRow>[];
  /** The policies a query is checked against, the same shape a server uses. */
  readonly policies: GridFieldPolicies;
  get(id: string): GridCatalogField<TRow> | undefined;
}

/** What a field of each kind allows unless its definition says otherwise. A list does not sort; free text is searched. */
export function gridFieldDefaults(kind: GridFieldKind): Omit<GridFieldPolicy, "kind"> {
  return {
    filterable: true,
    sortable: kind !== "multi",
    searchable: kind === "text" || kind === "enum" || kind === "multi",
  };
}

/**
 * The catalogue of a grid's fields. A field whose id is not a valid wire field is left out with a warning; two fields
 * with one id throw, because rows and cells would be addressed ambiguously.
 */
export function createGridFieldCatalog<TRow>(
  definitions: readonly GridFieldDefinition<TRow>[],
  warnings: GridWarnings,
): GridFieldCatalog<TRow> {
  const byId = new Map<string, GridCatalogField<TRow>>();
  const seen = new Set<string>();
  for (const definition of definitions) {
    if (seen.has(definition.id)) throw new Error(`The data grid has two columns with the id "${definition.id}"`);
    seen.add(definition.id);
    if (!GridFieldSchema.safeParse(definition.id).success) {
      warnings.warn(
        gridWarning("invalid-column", definition.id, `"${definition.id}" is not a valid field id; it is not queried`),
      );
      continue;
    }
    const defaults = gridFieldDefaults(definition.kind);
    byId.set(definition.id, {
      id: definition.id,
      kind: definition.kind,
      label: definition.label,
      read: definition.read,
      filterable: definition.filterable ?? defaults.filterable,
      sortable: definition.sortable ?? defaults.sortable,
      searchable: definition.searchable ?? defaults.searchable,
      options: definition.options ?? [],
      comparator: definition.comparator ?? null,
    });
  }
  const fields = [...byId.values()];
  const policies = new Map(
    fields.map((field: GridCatalogField<TRow>): [string, GridFieldPolicy] => [
      field.id,
      { kind: field.kind, filterable: field.filterable, sortable: field.sortable, searchable: field.searchable },
    ]),
  );
  return { fields, policies, get: (id: string): GridCatalogField<TRow> | undefined => byId.get(id) };
}

/**
 * A cell read as its field's kind. Text is kept with its folded form, so a filter folds it once per row. A value that is
 * not of the field's type reads as empty, as do `null`, a missing value, empty text and an empty list.
 */
export type GridCell =
  | { readonly kind: "empty" }
  | { readonly kind: "text"; readonly value: string; readonly folded: string }
  | { readonly kind: "number"; readonly value: number }
  | { readonly kind: "boolean"; readonly value: boolean }
  | { readonly kind: "date"; readonly value: string }
  | { readonly kind: "key"; readonly value: string | number }
  | { readonly kind: "list"; readonly values: readonly (string | number)[] };

const EMPTY: GridCell = { kind: "empty" };
const Finite = z.number().finite();
const TextCell = z.union([z.string().min(1), Finite.transform(String)]);
const InstantCell = z.union([
  Finite,
  z
    .date()
    .transform((date: Date): number => date.getTime())
    .pipe(Finite),
]);
const KeyCell = z.union([z.string().min(1), Finite]);
const ListCell = z.array(KeyCell).min(1);

/** The cell of `field` in `row`. */
export function readGridCell<TRow>(field: GridCatalogField<TRow>, row: TRow): GridCell {
  const input = field.read(row);
  switch (field.kind) {
    case "text": {
      const text = TextCell.safeParse(input);
      return text.success ? { kind: "text", value: text.data, folded: foldGridText(text.data) } : EMPTY;
    }
    case "number": {
      const number = Finite.safeParse(input);
      return number.success ? { kind: "number", value: number.data } : EMPTY;
    }
    case "instant": {
      const instant = InstantCell.safeParse(input);
      return instant.success ? { kind: "number", value: instant.data } : EMPTY;
    }
    case "boolean": {
      const flag = z.boolean().safeParse(input);
      return flag.success ? { kind: "boolean", value: flag.data } : EMPTY;
    }
    case "date": {
      const date = z.iso.date().safeParse(input);
      return date.success ? { kind: "date", value: date.data } : EMPTY;
    }
    case "enum": {
      const key = KeyCell.safeParse(input);
      return key.success ? { kind: "key", value: key.data } : EMPTY;
    }
    case "multi": {
      const list = ListCell.safeParse(input);
      return list.success ? { kind: "list", values: list.data } : EMPTY;
    }
  }
}
