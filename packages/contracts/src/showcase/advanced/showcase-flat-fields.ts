// A map of a row that the API must sort or aggregate by key (a day's booked hours, a lane's TEU) is stored as one flat
// field per key (#51, the owner's rule that everything runs on the server): `hours-2026-12-01`, `headhaul-MYPEN`. The
// dataset's allow-list names each, so a grid sorts and sums it like any other field; the row schemas read the fields
// back into the map the tables draw.

import { z } from "zod";

/** A stored row's fields, as JSON. */
export type FlatRow = Readonly<Record<string, z.core.util.JSONType>>;

/** The field that holds one key of a flattened map: `flatField("hours", "2026-12-01")` is `hours-2026-12-01`. */
export function flatField(prefix: string, key: string): string {
  return `${prefix}-${key}`;
}

/**
 * The map of `keys` read back from a row's flat fields (`prefix-key`), each value read by `value`. A field that does
 * not fit is an issue on its own path, so the row is refused as any other misfit is.
 */
export function flatMap<TValue>(
  row: FlatRow,
  prefix: string,
  keys: readonly string[],
  value: z.ZodType<TValue>,
  context: z.RefinementCtx,
): Record<string, TValue> {
  const entries: [string, TValue][] = [];
  for (const key of keys) {
    const field = flatField(prefix, key);
    const read = value.safeParse(row[field]);
    if (read.success) entries.push([key, read.data]);
    else context.addIssue({ code: "custom", path: [field], message: z.prettifyError(read.error) });
  }
  return Object.fromEntries(entries);
}
