// Group keys: what a row is grouped by, made stable. A missing value and an empty one each get an explicit bucket
// (`null`, `empty`) instead of vanishing or merging with a real value, and a group's id is derived from its whole
// path, so the same data always gives the same ids (expanded state and saved views can refer to them).

import { z } from "zod";

import { GridDecimal } from "../decimal/decimal";

/** The bounds on group keys from input. */
export interface GroupKeyLimits {
  /** The longest key text a saved configuration may hold. */
  readonly maxKeyLength: number;
}

/** The grid's group-key bounds. */
export const GROUP_KEY_LIMITS: GroupKeyLimits = { maxKeyLength: 1000 };

/** What a row may be grouped by. Compared by text: `1` and `"1"` are one key. */
export type GroupKeyInput = string | number | bigint | boolean | null | undefined;

/** A stable group key: the `null` bucket (no value), the `empty` bucket (blank text), or a value's text. */
export const GroupKeySchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("null") }).readonly(),
  z.object({ kind: z.literal("empty") }).readonly(),
  z.object({ kind: z.literal("value"), value: z.string().min(1).max(GROUP_KEY_LIMITS.maxKeyLength) }).readonly(),
]);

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

/** How keys are ordered: by value in `direction`, with the null and empty buckets first or last either way. */
export interface GroupKeyOrder {
  readonly direction: "asc" | "desc";
  /** Where the null and empty buckets go: `last` (the default) puts them after every value, empty before null. */
  readonly nulls: "first" | "last";
  /** Compares two value texts (a locale collation, say). By default numbers compare as numbers, before any text. */
  readonly compare?: (left: string, right: string) => number;
}

/** Where a bucket sorts among the buckets when the null and empty ones go last: values, then empty, then null. */
const BUCKET_RANK: Readonly<Record<GroupKey["kind"], number>> = { value: 0, empty: 1, null: 2 };

/** The default comparison of value texts: as exact numbers when both are numbers, numbers before text, else by code unit. */
export function compareGroupKeyText(left: string, right: string): number {
  const leftNumber = GridDecimal.parse(left);
  const rightNumber = GridDecimal.parse(right);
  if (leftNumber.ok && rightNumber.ok) {
    return leftNumber.value.compare(rightNumber.value);
  }
  if (leftNumber.ok !== rightNumber.ok) {
    return leftNumber.ok ? -1 : 1;
  }
  if (left === right) {
    return 0;
  }
  return left < right ? -1 : 1;
}

/** Orders two keys by `order`. */
export function compareGroupKeys(left: GroupKey, right: GroupKey, order: GroupKeyOrder): number {
  if (left.kind === "value" && right.kind === "value") {
    const compare = order.compare ?? compareGroupKeyText;
    return order.direction === "asc" ? compare(left.value, right.value) : compare(right.value, left.value);
  }
  return order.nulls === "last"
    ? BUCKET_RANK[left.kind] - BUCKET_RANK[right.kind]
    : BUCKET_RANK[right.kind] - BUCKET_RANK[left.kind];
}
