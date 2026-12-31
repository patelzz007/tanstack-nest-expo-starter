// Calendar-day filters on an instant column, read back (#51, FIL-005, FIL-006, FIL-012; ADR-0038). The day builders
// (`gridInstantDayFilter`, `gridInstantDayRangeFilter`) turn a day in the viewer's zone into `gte` and `lt` conditions
// on epoch milliseconds. A filter builder that reopens a saved or shared filter has to show those conditions as the
// days a person picked. This reads the shapes the builders make, in the viewer's zone, and nothing else: a bound that
// is not a midnight there, or any other shape, is not a day filter and is shown as it is.

import type { GridFilterCondition, GridFilterNode } from "@repo/contracts";
import { z } from "zod";

import { addLocalDays, type LocalDate, startOfLocalDateInTimeZone } from "../../time/local-date";
import { localDateInTimeZone } from "../../time/wall-clock";
import type { GridDayComparison } from "./grid-instant-days";

const EpochSchema = z.number().finite();

/** A day filter as a person picked it: one day and how instants relate to it, or a range of days, both included. */
export type GridInstantDayReading =
  | { readonly kind: "day"; readonly field: string; readonly comparison: GridDayComparison; readonly day: LocalDate }
  | { readonly kind: "range"; readonly field: string; readonly from: LocalDate; readonly to: LocalDate };

/** A bound: an instant condition with one value. */
interface Bound {
  readonly field: string;
  readonly operator: "lt" | "gte";
  readonly value: number;
}

/** The condition as a `lt` or `gte` bound, or `null`. */
function boundOf(node: GridFilterNode | undefined): Bound | null {
  if (node === undefined || node.kind !== "condition") return null;
  if (node.operator !== "lt" && node.operator !== "gte") return null;
  const value = EpochSchema.safeParse(node.value);
  return value.success ? { field: node.field, operator: node.operator, value: value.data } : null;
}

/** The day `epochMs` starts in `timeZone`, or `null` when it is not that day's midnight there. */
function midnightDay(epochMs: number, timeZone: string): LocalDate | null {
  const day = localDateInTimeZone(epochMs, timeZone);
  return startOfLocalDateInTimeZone(day, timeZone) === epochMs ? day : null;
}

/** Whether `node` is `isEmpty` on `field`. */
function isEmptyOn(node: GridFilterNode, field: string): boolean {
  const condition: GridFilterCondition | null = node.kind === "condition" ? node : null;
  return condition !== null && condition.field === field && condition.operator === "isEmpty";
}

/** A single bound read as a comparison with a day: `lt` a midnight is "before", `gte` one is "on or after". */
function readBound(bound: Bound, timeZone: string): GridInstantDayReading | null {
  const day = midnightDay(bound.value, timeZone);
  if (day === null) return null;
  return { kind: "day", field: bound.field, comparison: bound.operator === "lt" ? "before" : "onOrAfter", day };
}

/** `[gte start, lt end]` on one field, read as one day or a range of days. */
function readSpan(low: Bound, high: Bound, timeZone: string): GridInstantDayReading | null {
  if (low.field !== high.field || low.operator !== "gte" || high.operator !== "lt") return null;
  const from = midnightDay(low.value, timeZone);
  const after = midnightDay(high.value, timeZone);
  if (from === null || after === null || high.value <= low.value) return null;
  const to = addLocalDays(after, -1);
  return to === from
    ? { kind: "day", field: low.field, comparison: "on", day: from }
    : { kind: "range", field: low.field, from, to };
}

/** `[lt start, gte end, isEmpty]` on one field, where end is the next midnight: "not on" that day. */
function readNotOn(nodes: readonly GridFilterNode[], timeZone: string): GridInstantDayReading | null {
  const before = boundOf(nodes.at(0));
  const after = boundOf(nodes.at(1));
  if (before === null || after === null || nodes.length !== 3) return null;
  if (!nodes.slice(2).every((node: GridFilterNode): boolean => isEmptyOn(node, before.field))) return null;
  const span = readSpan({ ...before, operator: "gte" }, { ...after, operator: "lt" }, timeZone);
  const shaped = before.operator === "lt" && after.operator === "gte";
  return shaped && span?.kind === "day" && span.comparison === "on" ? { ...span, comparison: "notOn" } : null;
}

/**
 * The day filter `node` is, read in `timeZone`, or `null` when it is not one the day builders make there. A `lt` bound
 * reads as "before" its day and a `gte` bound as "on or after" its day, the two names of each such condition.
 */
export function readGridInstantDayFilter(node: GridFilterNode, timeZone: string): GridInstantDayReading | null {
  if (node.kind === "condition") {
    const bound = boundOf(node);
    return bound === null ? null : readBound(bound, timeZone);
  }
  if (node.combinator === "or") return readNotOn(node.children, timeZone);
  const low = boundOf(node.children.at(0));
  const high = boundOf(node.children.at(1));
  return low === null || high === null || node.children.length !== 2 ? null : readSpan(low, high, timeZone);
}
