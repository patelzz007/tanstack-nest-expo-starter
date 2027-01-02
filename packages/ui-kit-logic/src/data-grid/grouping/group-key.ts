// Group keys: what a row is grouped by, made stable. A missing value and an empty one each get an explicit bucket
// (`null`, `empty`) instead of vanishing or merging with a real value, and a group's id is derived from its whole
// path, so the same data always gives the same ids (expanded state and saved views can refer to them).

import { GRID_GROUP_KEY_MAX_LENGTH, GroupKeySchema } from "@repo/contracts";
import type { z } from "zod";

/** The bounds on group keys from input. */
export interface GroupKeyLimits {
  /** The longest key text a saved configuration may hold. */
  readonly maxKeyLength: number;
}

/** The bounds on a grouping. */
export interface GroupingLimits {
  /** The most grouping levels. */
  readonly maxLevels: number;
}

/** The grid's grouping bounds. */
export const GROUPING_LIMITS: GroupingLimits = { maxLevels: 8 };

/** The grid's group-key bounds. */
export const GROUP_KEY_LIMITS: GroupKeyLimits = { maxKeyLength: GRID_GROUP_KEY_MAX_LENGTH };

/** What a row may be grouped by. Compared by text: `1` and `"1"` are one key. */
export type GroupKeyInput = string | number | bigint | boolean | null | undefined;

// A stable group key (the `null` bucket, the `empty` bucket, or a value's text) is the wire's, in `@repo/contracts`.
export { GroupKeySchema };

/** One group key. */
export type GroupKey = z.infer<typeof GroupKeySchema>;

/** The `null` bucket's key. */
export const NULL_GROUP_KEY: GroupKey = { kind: "null" };

/** The `empty` bucket's key. */
export const EMPTY_GROUP_KEY: GroupKey = { kind: "empty" };

/** The key of a value: `null` and `undefined` go to the null bucket, text that is blank once trimmed to the empty one. */
export function toGroupKey(input: GroupKeyInput): GroupKey {
  if (input === null || input === undefined) {
    return NULL_GROUP_KEY;
  }
  const text = String(input);
  return text.trim() === "" ? EMPTY_GROUP_KEY : { kind: "value", value: text };
}

/** A key as one collision-free token: `n` (null), `e` (empty) or `v` followed by the value. */
export function groupKeyToken(key: GroupKey): string {
  switch (key.kind) {
    case "null":
      return "n";
    case "empty":
      return "e";
    case "value":
      return `v${key.value}`;
  }
}

/** The id of the group at `path`: the JSON array of its keys' tokens. The root (no keys) is `[]`. */
export function groupPathId(path: readonly GroupKey[]): string {
  return JSON.stringify(path.map(groupKeyToken));
}
