import type { Page } from "@repo/contracts";
import type { z } from "zod";

import { ApiException } from "../errors/api-exception.js";

/** Writes a position as the opaque text that callers pass back. */
export function encodeCursor<TPosition>(position: TPosition): string {
  return Buffer.from(JSON.stringify(position)).toString("base64url");
}

/** Reads a position back, or fails as invalid input when the text is not one of ours. */
export function decodeCursor<TPosition>(schema: z.ZodType<TPosition>, cursor: string): TPosition {
  try {
    return schema.parse(JSON.parse(Buffer.from(cursor, "base64url").toString("utf8")));
  } catch {
    throw new ApiException("VALIDATION_FAILED", "The cursor is not valid", {
      "query.cursor": ["Start again from the first page"],
    });
  }
}

/** The first page of what is left of a list, with the cursor for the rest. `positionOf` says where an item stands. */
export function pageOf<TItem, TPosition>(
  items: readonly TItem[],
  limit: number,
  positionOf: (item: TItem) => TPosition,
): Page<TItem> {
  const data = items.slice(0, limit);
  const last = data.at(-1);
  const nextCursor = last === undefined || items.length <= limit ? null : encodeCursor(positionOf(last));

  return { data, meta: { nextCursor, limit } };
}
