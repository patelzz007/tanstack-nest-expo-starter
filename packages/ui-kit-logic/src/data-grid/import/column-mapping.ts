// Column mapping: which column of the file fills which field of the consumer's record. The consumer declares its
// fields (id, label, type, required, aliases); the preview suggests a mapping by comparing names; the person adjusts
// it; checking it says what is wrong before anything is validated. Field ids must be unique (they key the records).

import { itemAt } from "../../list/item-at";
import type { ColumnValueType } from "../export/document-value";
import { findDuplicateGridIds } from "../ids/grid-ids";
import type { ParsedTable } from "./parsed-table";

/** One field of the consumer's record. */
export interface ImportField {
  readonly id: string;
  readonly label: string;
  readonly type: ColumnValueType;
  readonly required?: boolean;
  /** Other names the field goes by in files (`e-mail`, `mail`). */
  readonly aliases?: readonly string[];
}

/** One entry of a mapping: the field, and the index of the file's column that fills it (`null`: none). */
export interface ImportMappingEntry {
  readonly fieldId: string;
  readonly source: number | null;
}

/** A mapping: one entry per field. */
export type ImportMapping = readonly ImportMappingEntry[];

/** What is wrong with a mapping. */
export interface MappingIssue {
  readonly code: "unknown-field" | "source-out-of-range" | "required-unmapped";
  readonly fieldId: string;
  readonly message: string;
}

/** A checked mapping: the file column of each field, by field id. */
export type ResolvedMapping = ReadonlyMap<string, number | null>;

/** A name reduced for comparing: lower case, without accents, spaces or punctuation (`E-Mail ` → `email`). */
export function normalizedName(name: string): string {
  return name
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]/gu, "");
}

/** Throws when two fields share an id: Phase 1's duplicate check, with a message about import fields. */
export function assertUniqueFieldIds(fields: readonly ImportField[]): void {
  const duplicates = findDuplicateGridIds(fields.map((field: ImportField): string => field.id));
  if (duplicates.length > 0) {
    throw new Error(`Two import fields have the id "${duplicates.join('", "')}". Give each field its own id.`);
  }
}

/**
 * The mapping the preview suggests: each field takes the first unused column whose header or key matches the field's
 * id, label or an alias, compared as {@link normalizedName}s. Fields without a match map to nothing.
 */
export function suggestMapping(table: Pick<ParsedTable, "headers" | "keys">, fields: readonly ImportField[]): ImportMapping {
  assertUniqueFieldIds(fields);
  const used = new Set<number>();
  const columnNames = table.headers.map(
    (header: string, index: number): ReadonlySet<string> =>
      new Set([normalizedName(header), normalizedName(itemAt(table.keys, index, header))]),
  );
  return fields.map((field: ImportField): ImportMappingEntry => {
    const names = new Set([field.id, field.label, ...(field.aliases ?? [])].map(normalizedName));
    const source = columnNames.findIndex(
      (candidates: ReadonlySet<string>, index: number): boolean =>
        !used.has(index) && [...candidates].some((name: string): boolean => name.length > 0 && names.has(name)),
    );
    if (source === -1) {
      return { fieldId: field.id, source: null };
    }
    used.add(source);
    return { fieldId: field.id, source };
  });
}

/**
 * Checks a mapping against the fields and the file's columns: every entry names a known field and an existing column,
 * and every required field is mapped. A field the mapping leaves out maps to nothing.
 */
export function checkMapping(
  mapping: ImportMapping,
  fields: readonly ImportField[],
  columnCount: number,
): { readonly ok: true; readonly mapping: ResolvedMapping } | { readonly ok: false; readonly issues: readonly MappingIssue[] } {
  assertUniqueFieldIds(fields);
  const known = new Set(fields.map((field: ImportField): string => field.id));
  const issues: MappingIssue[] = [];
  const resolved = new Map<string, number | null>(fields.map((field: ImportField): [string, null] => [field.id, null]));
  for (const entry of mapping) {
    if (!known.has(entry.fieldId)) {
      issues.push({ code: "unknown-field", fieldId: entry.fieldId, message: `There is no field "${entry.fieldId}".` });
    } else if (entry.source !== null && (!Number.isInteger(entry.source) || entry.source < 0 || entry.source >= columnCount)) {
      issues.push({
        code: "source-out-of-range",
        fieldId: entry.fieldId,
        message: `The file has no column ${String(entry.source)}.`,
      });
    } else {
      resolved.set(entry.fieldId, entry.source);
    }
  }
  for (const field of fields) {
    if (field.required === true && resolved.get(field.id) === null) {
      issues.push({
        code: "required-unmapped",
        fieldId: field.id,
        message: `"${field.label}" is required, but no column fills it.`,
      });
    }
  }
  return issues.length === 0 ? { ok: true, mapping: resolved } : { ok: false, issues };
}
