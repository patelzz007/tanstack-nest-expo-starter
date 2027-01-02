// Filter validation and normalisation (#51, FIL-022; spec §5.2 "invalid query state must be rejected or normalised
// through a documented process"; Phase 0 answer 7). A filter from outside the code (a URL, saved preferences, an old
// version of the app) is read part by part. What cannot be used is dropped with a warning, never thrown:
//
// | What                                         | Warning                    | What happens                          |
// | -------------------------------------------- | -------------------------- | ------------------------------------- |
// | A condition on a field the grid lacks        | `filter-without-column`    | The condition is dropped              |
// | A field that does not filter                 | `filter-without-column`    | The condition is dropped              |
// | An operator the grid does not know           | `filter-unknown-operator`  | The condition is dropped              |
// | An operator or value the field's kind refuses| `filter-type-mismatch`     | The condition is dropped              |
// | A node that is neither condition nor group   | `filter-invalid`           | The node is dropped                   |
// | A group deeper than the bound                | `query-limit-exceeded`     | The group is dropped, unread          |
// | More children, conditions or values          | `query-limit-exceeded`     | The ones past the bound are dropped   |
//
// A group left with nothing is dropped too, and a filter with nothing left is `null`. The walk never goes deeper than
// `GRID_FILTER_MAX_DEPTH` and never reads more than `GRID_FILTER_MAX_CHILDREN` children of a group, so a hostile input
// costs no more than a valid one.

import {
  GRID_FILTER_MAX_CHILDREN,
  GRID_FILTER_MAX_CONDITIONS,
  GRID_FILTER_MAX_DEPTH,
  GRID_FILTER_OPERATORS,
  GRID_MAX_SET_VALUES,
  gridConditionFits,
  type GridFilterCondition,
  GridFilterCombinatorSchema,
  GridFilterConditionSchema,
  type GridFilterGroup,
  type GridFilterNode,
} from "@repo/contracts";
import { z } from "zod";

import type { GridWarnings } from "../ports/grid-ports";
import { gridWarning } from "../types/grid-warning";
import type { GridFieldCatalog } from "./grid-field";

const NodeKindSchema = z.looseObject({ kind: z.enum(["condition", "group"]) });
/** A node as it arrives: an object, or `null` for anything else in a list of children (read without recursing). */
type NodeInput = object | null;
const NodeInputSchema = z.looseObject({}).nullable().catch(null);
const LooseGroupSchema = z.looseObject({
  kind: z.literal("group"),
  combinator: GridFilterCombinatorSchema,
  children: z.array(NodeInputSchema),
});
const LooseConditionSchema = z.looseObject({ kind: z.literal("condition"), field: z.string(), operator: z.string() });
const SetValuesSchema = z.looseObject({ values: z.array(z.union([z.string(), z.number()])) });

/** What one walk over a filter carries: the grid's fields, where warnings go, and how many conditions are kept. */
interface Walk<TRow> {
  readonly catalog: GridFieldCatalog<TRow>;
  readonly warnings: GridWarnings;
  conditions: number;
  /** Whether the condition bound has been reported, so it is reported once. */
  overflowReported: boolean;
}

/** Whether `operator` is one the contract defines. */
function isKnownOperator(operator: string): boolean {
  return GRID_FILTER_OPERATORS.some((known: string): boolean => known === operator);
}

/** The input with a set's values cut to the bound, with a warning, so a long list keeps its first values. */
function boundSetValues(input: NodeInput, path: string, warnings: GridWarnings): NodeInput {
  const set = SetValuesSchema.safeParse(input);
  if (!set.success || set.data.values.length <= GRID_MAX_SET_VALUES) return input;
  warnings.warn(
    gridWarning("query-limit-exceeded", path, `A condition lists at most ${GRID_MAX_SET_VALUES} values; the rest are dropped`),
  );
  return { ...set.data, values: set.data.values.slice(0, GRID_MAX_SET_VALUES) };
}

/** One condition, checked against the field it names, or `null` after the warning that says why it is dropped. */
function normalizeCondition<TRow>(input: NodeInput, path: string, walk: Walk<TRow>): GridFilterCondition | null {
  const { warnings } = walk;
  const loose = LooseConditionSchema.safeParse(input);
  if (!loose.success) {
    warnings.warn(gridWarning("filter-invalid", path, "A condition needs a field and an operator; it is dropped"));
    return null;
  }
  const { field: id, operator } = loose.data;
  const field = walk.catalog.get(id);
  if (field === undefined || !field.filterable) {
    warnings.warn(gridWarning("filter-without-column", id, `No column "${id}" can be filtered; its condition is dropped`));
    return null;
  }
  if (!isKnownOperator(operator)) {
    warnings.warn(gridWarning("filter-unknown-operator", id, `"${operator}" is not a filter operator; the condition is dropped`));
    return null;
  }
  const parsed = GridFilterConditionSchema.safeParse(boundSetValues(input, path, warnings));
  if (!parsed.success) {
    warnings.warn(gridWarning("filter-invalid", path, `The "${operator}" condition on "${id}" cannot be read; it is dropped`));
    return null;
  }
  if (!gridConditionFits(field.kind, parsed.data)) {
    warnings.warn(
      gridWarning("filter-type-mismatch", id, `The ${field.kind} column "${id}" cannot take "${operator}" with these values`),
    );
    return null;
  }
  return parsed.data;
}

/** One node at `level` (the root group is level 1), or `null` when nothing of it is kept. */
function normalizeNode<TRow>(input: NodeInput, path: string, level: number, walk: Walk<TRow>): GridFilterNode | null {
  const kind = NodeKindSchema.safeParse(input);
  if (!kind.success) {
    walk.warnings.warn(gridWarning("filter-invalid", path, "A filter node is neither a condition nor a group; it is dropped"));
    return null;
  }
  if (kind.data.kind === "group") return normalizeGroup(input, path, level, walk);
  if (walk.conditions >= GRID_FILTER_MAX_CONDITIONS) {
    if (!walk.overflowReported) {
      walk.warnings.warn(
        gridWarning(
          "query-limit-exceeded",
          path,
          `A filter holds at most ${GRID_FILTER_MAX_CONDITIONS} conditions; the rest are dropped`,
        ),
      );
      walk.overflowReported = true;
    }
    return null;
  }
  const condition = normalizeCondition(input, path, walk);
  if (condition !== null) walk.conditions += 1;
  return condition;
}

/** A group at `level`, or `null` when it is too deep, unreadable or left empty. */
function normalizeGroup<TRow>(input: NodeInput, path: string, level: number, walk: Walk<TRow>): GridFilterGroup | null {
  const { warnings } = walk;
  if (level > GRID_FILTER_MAX_DEPTH) {
    warnings.warn(
      gridWarning("query-limit-exceeded", path, `Filter groups nest at most ${GRID_FILTER_MAX_DEPTH} deep; this one is dropped`),
    );
    return null;
  }
  const group = LooseGroupSchema.safeParse(input);
  if (!group.success) {
    warnings.warn(gridWarning("filter-invalid", path, "A filter group needs a combinator and a list of children; it is dropped"));
    return null;
  }
  const { combinator, children: given } = group.data;
  if (given.length > GRID_FILTER_MAX_CHILDREN) {
    warnings.warn(
      gridWarning(
        "query-limit-exceeded",
        path,
        `A filter group holds at most ${GRID_FILTER_MAX_CHILDREN} children; the rest are dropped`,
      ),
    );
  }
  const children = given
    .slice(0, GRID_FILTER_MAX_CHILDREN)
    .map((child: NodeInput, index: number): GridFilterNode | null =>
      normalizeNode(child, `${path}.children.${index}`, level + 1, walk),
    )
    .filter((child: GridFilterNode | null): child is GridFilterNode => child !== null);
  return children.length === 0 ? null : { kind: "group", combinator, children };
}

/**
 * A filter from outside the code, as the grid can use it: every condition names a filterable field of the catalogue
 * with an operator and values its kind takes, and every bound holds. A single condition at the root is read as a group
 * of one. Returns `null` when nothing usable is left.
 */
export function normalizeGridFilter<TRow>(
  input: NodeInput,
  catalog: GridFieldCatalog<TRow>,
  warnings: GridWarnings,
): GridFilterGroup | null {
  if (input === null) return null;
  const walk: Walk<TRow> = { catalog, warnings, conditions: 0, overflowReported: false };
  const node = normalizeNode(input, "filter", 1, walk);
  if (node === null || node.kind === "group") return node;
  return { kind: "group", combinator: "and", children: [node] };
}
