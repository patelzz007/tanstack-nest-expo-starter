// Which groups are open, as a value a grid can keep, save and put in a URL. It is a default (every group open, or
// every group closed) and the ids that differ from it, so "expand all" and "collapse all" are one small value however
// many groups there are, and a group that appears later (new data) follows the default.

import { z } from "zod";

/** The bounds on an expansion read from input. */
export interface GroupExpansionLimits {
  /** The most ids that differ from the default. */
  readonly maxExceptions: number;
  /** The longest group id. */
  readonly maxIdLength: number;
}

/** The grid's expansion bounds. */
export const GROUP_EXPANSION_LIMITS: GroupExpansionLimits = { maxExceptions: 10_000, maxIdLength: 10_000 };

/** Which groups are open: all but `except` when `default` is `expanded`, only `except` when it is `collapsed`. */
export const GroupExpansionSchema = z
  .object({
    default: z.enum(["expanded", "collapsed"]),
    except: z.array(z.string().max(GROUP_EXPANSION_LIMITS.maxIdLength)).max(GROUP_EXPANSION_LIMITS.maxExceptions),
  })
  .readonly();

/** Which groups are open. */
export type GroupExpansion = z.infer<typeof GroupExpansionSchema>;

/** Every group open. */
export const ALL_GROUPS_EXPANDED: GroupExpansion = { default: "expanded", except: [] };

/** Every group closed. */
export const ALL_GROUPS_COLLAPSED: GroupExpansion = { default: "collapsed", except: [] };

/** Whether the group `id` is open. */
export function isGroupExpanded(expansion: GroupExpansion, id: string): boolean {
  return expansion.except.includes(id) === (expansion.default === "collapsed");
}

/** The expansion with the group `id` opened or closed (the other way from now). */
export function toggleGroupExpansion(expansion: GroupExpansion, id: string): GroupExpansion {
  const except = expansion.except.includes(id)
    ? expansion.except.filter((other) => other !== id)
    : [...expansion.except, id].slice(-GROUP_EXPANSION_LIMITS.maxExceptions);
  return { default: expansion.default, except };
}

/** A fast test of whether a group is open, for drawing many groups: the ids are read into a set once. */
export function groupExpansionPredicate(expansion: GroupExpansion): (id: string) => boolean {
  const except = new Set(expansion.except);
  const openByDefault = expansion.default === "expanded";
  return (id) => except.has(id) !== openByDefault;
}
