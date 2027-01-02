// Bounded JSON: the only shape an opaque part of the preferences (a saved filter's value, the pivot module's own
// configuration) may take. Stored text is untrusted, so its depth, its list lengths, its object sizes and its strings
// are all capped (spec §10). The schema is built level by level, so validating it never recurses without end.

import { GRID_FILTER_MAX_DEPTH } from "@repo/contracts";
import { z } from "zod";

/** A JSON value: what a store can hold and `JSON.stringify` writes back unchanged. */
export type PreferencesJsonValue =
  | string
  | number
  | boolean
  | null
  | readonly PreferencesJsonValue[]
  | { readonly [key: string]: PreferencesJsonValue };

/** How deep a JSON value inside the preferences may nest. */
export const PREFERENCES_JSON_MAX_DEPTH = 8;
/** The most items a JSON list, or keys a JSON object, inside the preferences may hold. */
export const PREFERENCES_JSON_MAX_ENTRIES = 1000;
/** The longest string a JSON value inside the preferences may hold. */
export const PREFERENCES_JSON_MAX_STRING_LENGTH = 10_000;

const JsonScalarSchema = z.union([z.string().max(PREFERENCES_JSON_MAX_STRING_LENGTH), z.number(), z.boolean(), z.null()]);

/** Whether a parsed JSON object holds no more keys than the limit. */
function hasFewEntries(record: Readonly<Record<string, PreferencesJsonValue>>): boolean {
  return Object.keys(record).length <= PREFERENCES_JSON_MAX_ENTRIES;
}

/** The schema of a JSON value that nests at most `depth` levels below its own. */
function jsonSchemaOfDepth(depth: number): z.ZodType<PreferencesJsonValue> {
  if (depth === 0) {
    return JsonScalarSchema;
  }
  const inner = jsonSchemaOfDepth(depth - 1);
  return z.union([
    JsonScalarSchema,
    z.array(inner).max(PREFERENCES_JSON_MAX_ENTRIES),
    z.record(z.string().max(PREFERENCES_JSON_MAX_STRING_LENGTH), inner).refine(hasFewEntries),
  ]);
}

/** Any JSON value within the depth, length and size limits. Zod drops a `__proto__` key, so nothing is polluted. */
export const PreferencesJsonSchema: z.ZodType<PreferencesJsonValue> = jsonSchemaOfDepth(PREFERENCES_JSON_MAX_DEPTH);

/**
 * How deep a saved column filter's value may nest: the filter builder's deepest tree (`GRID_FILTER_MAX_DEPTH` groups,
 * each a group object and its list of children) with a set condition's list of values at the bottom.
 */
export const PREFERENCES_FILTER_VALUE_MAX_DEPTH = 2 * GRID_FILTER_MAX_DEPTH + 2;

/**
 * How deep a whole stored document may nest before its own schema reads it: its own levels (a saved view's snapshot,
 * its query, its filters) and the deepest filter value. Each part is then bounded by its own schema.
 */
export const PREFERENCES_DOCUMENT_MAX_DEPTH = PREFERENCES_FILTER_VALUE_MAX_DEPTH + 12;

/** A saved column filter's value: bounded JSON deep enough for a filter tree. */
export const PreferencesFilterValueJsonSchema: z.ZodType<PreferencesJsonValue> = jsonSchemaOfDepth(
  PREFERENCES_FILTER_VALUE_MAX_DEPTH,
);

/** A whole stored document as bounded JSON, before the document's own schema reads it. */
export const PreferencesDocumentJsonSchema: z.ZodType<PreferencesJsonValue> = jsonSchemaOfDepth(PREFERENCES_DOCUMENT_MAX_DEPTH);
