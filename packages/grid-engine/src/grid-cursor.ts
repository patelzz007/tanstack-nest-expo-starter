// The cursor of a grid page read from cursor to cursor. It holds where the last row stood in the order, so the next
// page starts after it even when rows before it come and go, and a fingerprint of the query, so a cursor is never read
// with another query than the one that made it.
import { createHash } from "node:crypto";

import { CursorSchema, type GridMatch } from "@repo/contracts";
import { z } from "zod";

import { encodeCursor } from "./cursor-text.js";
import type { GridScalar } from "./grid-catalog.js";
import type { GridOrder } from "./grid-order.js";
import { GridRefusal } from "./grid-refusal.js";

const FINGERPRINT_LENGTH = 16;
const ScalarSchema = z.union([z.string(), z.number(), z.boolean(), z.null()]);

/**
 * Where a page ended: the sort values of its last row, or only that row's id when its values do not fit a cursor,
 * such as a long title. `query` is the fingerprint of the query.
 */
export const GridPositionSchema = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("key"), query: z.string(), key: z.array(ScalarSchema) }),
  z.strictObject({ kind: z.literal("after"), query: z.string(), after: ScalarSchema }),
]);
export type GridPosition = z.infer<typeof GridPositionSchema>;

/**
 * What a cursor belongs to: the order, the filter and the search, and of tree rows the level (its parent's id, or
 * `null` at the top). A page size may change between pages.
 */
export function queryFingerprint(order: GridOrder, match: GridMatch, level?: string | null): string {
  return createHash("sha256")
    .update(JSON.stringify(level === undefined ? [order, match] : [order, match, level]))
    .digest("base64url")
    .slice(0, FINGERPRINT_LENGTH);
}

/** The cursor of a page that ended at a row with these sort values, or at this id when they do not fit. */
export function gridCursor(query: string, key: readonly GridScalar[], id: GridScalar): string {
  const full = encodeCursor({ kind: "key", query, key });
  return CursorSchema.safeParse(full).success ? full : encodeCursor({ kind: "after", query, after: id });
}

/**
 * The position a cursor names, in the form `schema` gives it. Fails as invalid input, at `path`, when it is not ours or
 * belongs to another query than the one whose fingerprint is `query`.
 */
export function readCursorAt<TPosition extends { readonly query: string }>(
  schema: z.ZodType<TPosition>,
  cursor: string,
  query: string,
  path: string,
): TPosition {
  const refuse = (): GridRefusal => new GridRefusal("The cursor is not valid", { [path]: ["Start again from the first page"] });

  let position: TPosition;
  try {
    position = schema.parse(JSON.parse(Buffer.from(cursor, "base64url").toString("utf8")));
  } catch {
    throw refuse();
  }
  if (position.query !== query) throw refuse();

  return position;
}

/** The position a grid page's cursor names. Fails as invalid input when it is not ours, or belongs to another query. */
export function readGridCursor(cursor: string, query: string, path: string): GridPosition {
  return readCursorAt(GridPositionSchema, cursor, query, path);
}
