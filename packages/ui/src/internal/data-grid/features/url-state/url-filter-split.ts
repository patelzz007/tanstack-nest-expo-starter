// The grid's filter slices from a query's filter (#51, FIL-017): the inverse of `gridFilterOf`. The address carries
// one filter, the column filters and the filter builder's tree joined with AND; reading it back gives each filter
// bar column its control's value again (text "contains", a select's or multi-select's "in", a boolean or number
// select's "eq", a date range's "gte" and "lt"), and whatever is left becomes the builder's tree. A condition the bar
// could show but that was written by the builder may come back in the bar: the rows are the same, since every part is
// joined with AND.

import type { GridFilterGroup, GridFilterNode } from "@repo/contracts";
import type { ColumnFilter } from "@tanstack/react-table";
import { z } from "zod";

import { withFilterTree } from "../filter-builder/filter-tree-slice";
import type { GridColumnFilterEntry } from "../filtering/filtering";

const TextConditionSchema = z.object({ kind: z.literal("condition"), operator: z.literal("contains"), value: z.string() });
const SetConditionSchema = z.object({
  kind: z.literal("condition"),
  operator: z.literal("in"),
  values: z.array(z.union([z.string(), z.number()])),
});
const EqualsConditionSchema = z.object({
  kind: z.literal("condition"),
  operator: z.literal("eq"),
  value: z.union([z.boolean(), z.number()]),
});
const BoundConditionSchema = z.object({
  kind: z.literal("condition"),
  operator: z.enum(["gte", "lt"]),
  value: z.number(),
});

/** One root condition still to be claimed by a control, and where it sits. */
interface Part {
  readonly node: GridFilterNode;
  claimed: boolean;
}

/** The first unclaimed part on `field` that `schema` reads, claimed, and what it read; `null` when there is none. */
function claim<TValue>(parts: readonly Part[], field: string, schema: z.ZodType<TValue>): TValue | null {
  for (const part of parts) {
    if (part.claimed || part.node.kind !== "condition" || part.node.field !== field) continue;
    const parsed = schema.safeParse(part.node);
    if (parsed.success) {
      part.claimed = true;
      return parsed.data;
    }
  }
  return null;
}

/** The value of one control of the filter bar, from the parts it claims; `null` when none is there. */
function controlValueOf(parts: readonly Part[], entry: GridColumnFilterEntry): ColumnFilter["value"] | null {
  switch (entry.editor.kind) {
    case "text":
      return claim(parts, entry.id, TextConditionSchema)?.value ?? null;
    case "select":
      // A boolean or number select holds the value itself, sent as "equals"; a text select holds a list of one.
      return entry.editor.valueType === "boolean" || entry.editor.valueType === "number"
        ? (claim(parts, entry.id, EqualsConditionSchema)?.value ?? null)
        : (claim(parts, entry.id, SetConditionSchema)?.values ?? null);
    case "multi-select":
      return claim(parts, entry.id, SetConditionSchema)?.values ?? null;
    case "date-range": {
      const from = claim(parts, entry.id, BoundConditionSchema.extend({ operator: z.literal("gte") }))?.value ?? null;
      const to = claim(parts, entry.id, BoundConditionSchema.extend({ operator: z.literal("lt") }))?.value ?? null;
      return from === null && to === null ? null : { from, to };
    }
  }
}

/**
 * The column filters (and the builder's tree entry) a query's filter stands for. An AND root gives each filter bar
 * control the first condition it can show; an OR root is a tree as it is.
 */
export function columnFiltersOfFilter(filter: GridFilterGroup | null, entries: readonly GridColumnFilterEntry[]): ColumnFilter[] {
  if (filter === null) return [];
  if (filter.combinator === "or") return withFilterTree([], filter);
  const parts: Part[] = filter.children.map((node: GridFilterNode): Part => ({ node, claimed: false }));
  const controls = entries.flatMap((entry: GridColumnFilterEntry): ColumnFilter[] => {
    const value = controlValueOf(parts, entry);
    return value === null ? [] : [{ id: entry.id, value }];
  });
  const rest = parts.filter((part: Part): boolean => !part.claimed).map((part: Part): GridFilterNode => part.node);
  return withFilterTree(controls, rest.length === 0 ? null : { kind: "group", combinator: "and", children: rest });
}
