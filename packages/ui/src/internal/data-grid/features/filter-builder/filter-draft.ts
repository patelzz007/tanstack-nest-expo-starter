// The filter builder's draft (#51, FIL-012, FIL-013, FIL-005, FIL-006): the tree a person edits before applying it.
// A draft holds text the way the controls hold it (a typed number, a picked day, ticked options), so a half-typed
// condition is not lost and can be shown as incomplete. Reading a filter into a draft and writing a draft back are the
// only ways between the two: a condition the builder cannot show (another zone's day, an operator its column's kind
// does not offer) is kept as it is and written back unchanged, so opening and applying never loses a filter. The
// contract's bounds (depth, children per group, conditions) decide what may be added, and operators are typed per kind.
// Every function is pure; the tree is at most GRID_FILTER_MAX_DEPTH deep, so walking it recursively is bounded.

import {
  GRID_FILTER_MAX_CHILDREN,
  GRID_FILTER_MAX_CONDITIONS,
  GRID_FILTER_MAX_DEPTH,
  type GridFieldKind,
  type GridFilterCombinator,
  type GridFilterCondition,
  type GridFilterGroup,
  type GridFilterNode,
} from "@repo/contracts";
import {
  type GridDayComparison,
  type GridFieldOption,
  gridInstantDayFilter,
  gridInstantDayRangeFilter,
  LocalDateSchema,
  readGridInstantDayFilter,
} from "@repo/ui-kit-logic";
import { z } from "zod";

/** A field the builder can filter: what its picker and its operand controls need. */
export interface FilterBuilderField {
  readonly id: string;
  readonly label: string;
  readonly kind: GridFieldKind;
  /** The choices of an enum or multi-select field. */
  readonly options: readonly GridFieldOption[];
}

/** The operators the builder offers. Day operators (`on`, `notOn`, `before`, `onOrAfter`, `days`) are for instants. */
export type FilterBuilderOperator =
  | "contains"
  | "notContains"
  | "startsWith"
  | "endsWith"
  | "eq"
  | "neq"
  | "lt"
  | "lte"
  | "gt"
  | "gte"
  | "between"
  | "in"
  | "notIn"
  | "on"
  | "notOn"
  | "before"
  | "onOrAfter"
  | "days"
  | "isEmpty"
  | "isNotEmpty";

const EMPTINESS: readonly FilterBuilderOperator[] = ["isEmpty", "isNotEmpty"];

/** The operators of each kind, in the order a picker lists them (FILTERING.md, "What each operator means"). */
export const FILTER_BUILDER_OPERATORS = {
  text: ["contains", "notContains", "eq", "neq", "startsWith", "endsWith", ...EMPTINESS],
  number: ["eq", "neq", "lt", "lte", "gt", "gte", "between", ...EMPTINESS],
  boolean: ["eq", ...EMPTINESS],
  instant: ["on", "notOn", "before", "onOrAfter", "days", ...EMPTINESS],
  date: ["eq", "neq", "lt", "lte", "gt", "gte", "between", ...EMPTINESS],
  enum: ["in", "notIn", ...EMPTINESS],
  multi: ["in", "notIn", ...EMPTINESS],
} satisfies Record<GridFieldKind, readonly FilterBuilderOperator[]>;

/** The operator a new condition starts with: the first its kind offers. */
const FIRST_OPERATOR = {
  text: "contains",
  number: "eq",
  boolean: "eq",
  instant: "on",
  date: "eq",
  enum: "in",
  multi: "in",
} satisfies Record<GridFieldKind, FilterBuilderOperator>;

/** A condition as the controls hold it. `value` and `to` are typed text; `values` are ticked option values as text. */
export interface DraftCondition {
  readonly kind: "condition";
  readonly key: string;
  readonly field: string;
  readonly operator: FilterBuilderOperator;
  readonly value: string;
  readonly to: string;
  readonly values: readonly string[];
}

/** A condition the builder cannot show, kept and written back as it is. */
export interface DraftKept {
  readonly kind: "kept";
  readonly key: string;
  readonly node: GridFilterCondition;
}

/** A group of the draft. */
export interface DraftGroup {
  readonly kind: "group";
  readonly key: string;
  readonly combinator: GridFilterCombinator;
  readonly children: readonly DraftNode[];
}

export type DraftNode = DraftCondition | DraftKept | DraftGroup;

/** The whole draft: its root group and the next key, so keys stay stable and deterministic (server and client agree). */
export interface FilterDraft {
  readonly root: DraftGroup;
  readonly nextKey: number;
}

/** Why a condition cannot be applied yet. */
export type DraftProblem = "missing-value" | "invalid-number" | "invalid-day" | "invalid-range" | "no-options";

/** A draft written as a filter, or the conditions that still need something, by key. */
export type DraftWriting =
  | { readonly ok: true; readonly filter: GridFilterGroup | null }
  | { readonly ok: false; readonly problems: ReadonlyMap<string, DraftProblem> };

/** What reading and writing need besides the tree. */
export interface DraftContext {
  readonly fields: readonly FilterBuilderField[];
  /** The viewer's IANA zone: day operators on instants are read and written in it (ADR-0038). */
  readonly timeZone: string;
}

const NumberTextSchema = z
  .string()
  .trim()
  .regex(/^-?(\d+(\.\d*)?|\.\d+)(e[+-]?\d+)?$/i);
const FiniteSchema = z.number().finite();

/** Whether `operator` is offered for `kind`. */
export function isOperatorOf(kind: GridFieldKind, operator: string): boolean {
  return FILTER_BUILDER_OPERATORS[kind].some((offered: FilterBuilderOperator): boolean => offered === operator);
}

/** The field with id `id`, if the builder has it. */
function fieldOf(context: DraftContext, id: string): FilterBuilderField | undefined {
  return context.fields.find((field: FilterBuilderField): boolean => field.id === id);
}

/** A key, and the draft's counter after it. */
function keyed(nextKey: number): { readonly key: string; readonly nextKey: number } {
  return { key: `n${String(nextKey)}`, nextKey: nextKey + 1 };
}

/** A new condition on `field` with its kind's first operator and nothing typed. */
export function blankCondition(field: FilterBuilderField, key: string): DraftCondition {
  return { kind: "condition", key, field: field.id, operator: FIRST_OPERATOR[field.kind], value: "", to: "", values: [] };
}

/** Text a control shows for a condition operand. */
function textOf(value: string | number | boolean): string {
  return String(value);
}

/** Reading state: the counter, threaded through the walk. */
interface Reading {
  nextKey: number;
}

/** The schema an operand of a scalar kind matches, so a condition the controls would write differently is kept instead. */
const OPERAND_OF_KIND = {
  text: z.string(),
  number: FiniteSchema,
  boolean: z.boolean(),
  date: LocalDateSchema,
  instant: FiniteSchema,
} satisfies Record<Exclude<GridFieldKind, "enum" | "multi">, z.ZodType>;

/** Whether every operand is one `field`'s controls hold: of its kind, or one of its options. */
function fits(field: FilterBuilderField, operands: readonly (string | number | boolean)[]): boolean {
  const { kind } = field;
  if (kind !== "enum" && kind !== "multi") {
    return operands.every((operand: string | number | boolean): boolean => OPERAND_OF_KIND[kind].safeParse(operand).success);
  }
  return operands.every((operand: string | number | boolean): boolean =>
    field.options.some((option: GridFieldOption): boolean => option.value === operand),
  );
}

/** A condition as the draft holds it, or `null` when the builder cannot show it as it is. */
function conditionDraft(condition: GridFilterCondition, field: FilterBuilderField, key: string): DraftCondition | null {
  const base = { kind: "condition", key, field: field.id, value: "", to: "", values: [] } satisfies Omit<
    DraftCondition,
    "operator"
  >;
  switch (condition.operator) {
    case "isEmpty":
    case "isNotEmpty":
      return { ...base, operator: condition.operator };
    case "in":
    case "notIn":
      return isOperatorOf(field.kind, condition.operator) && fits(field, condition.values)
        ? { ...base, operator: condition.operator, values: condition.values.map(textOf) }
        : null;
    case "between":
      return isOperatorOf(field.kind, condition.operator) && fits(field, [condition.from, condition.to])
        ? { ...base, operator: "between", value: textOf(condition.from), to: textOf(condition.to) }
        : null;
    default:
      if (
        field.kind === "enum" &&
        (condition.operator === "eq" || condition.operator === "neq") &&
        fits(field, [condition.value])
      ) {
        return { ...base, operator: condition.operator === "eq" ? "in" : "notIn", values: [textOf(condition.value)] };
      }
      return isOperatorOf(field.kind, condition.operator) && fits(field, [condition.value])
        ? { ...base, operator: condition.operator, value: textOf(condition.value) }
        : null;
  }
}

/** The draft of an instant day filter `node` reads as, or `null`. */
function dayDraft(node: GridFilterNode, context: DraftContext, key: string): DraftCondition | null {
  const reading = readGridInstantDayFilter(node, context.timeZone);
  if (reading === null || fieldOf(context, reading.field)?.kind !== "instant") return null;
  const base = { kind: "condition", key, field: reading.field, values: [] } satisfies Partial<DraftCondition>;
  return reading.kind === "range"
    ? { ...base, operator: "days", value: reading.from, to: reading.to }
    : { ...base, operator: dayOperatorOf(reading.comparison), value: reading.day, to: "" };
}

/** The builder's operator of a day comparison. The reader gives only on, not on, before and on or after. */
export function dayOperatorOf(comparison: GridDayComparison): FilterBuilderOperator {
  return comparison === "notOn" ? "notOn" : comparison === "before" ? "before" : comparison === "onOrAfter" ? "onOrAfter" : "on";
}

/** One node of a filter as the draft holds it. */
function nodeDraft(node: GridFilterNode, context: DraftContext, reading: Reading): DraftNode {
  const { key, nextKey } = keyed(reading.nextKey);
  reading.nextKey = nextKey;
  const day = dayDraft(node, context, key);
  if (day !== null) return day;
  if (node.kind === "group") {
    return {
      kind: "group",
      key,
      combinator: node.combinator,
      children: node.children.map((child: GridFilterNode): DraftNode => nodeDraft(child, context, reading)),
    };
  }
  const field = fieldOf(context, node.field);
  const draft = field === undefined ? null : conditionDraft(node, field, key);
  return draft ?? { kind: "kept", key, node };
}

/** The draft of a filter. No filter is an empty AND group; a root that is itself a day filter sits inside one. */
export function readFilterDraft(filter: GridFilterGroup | null, context: DraftContext): FilterDraft {
  const reading: Reading = { nextKey: 0 };
  const root = filter === null ? null : nodeDraft(filter, context, reading);
  if (root?.kind === "group") return { root, nextKey: reading.nextKey };
  const { key, nextKey } = keyed(reading.nextKey);
  return { root: { kind: "group", key, combinator: "and", children: root === null ? [] : [root] }, nextKey };
}

/** A typed number, or `null`. */
function numberOf(text: string): number | null {
  const parsed = NumberTextSchema.safeParse(text);
  const value = parsed.success ? FiniteSchema.safeParse(Number(parsed.data)) : null;
  return value?.success === true ? value.data : null;
}

/** A picked day, or `null`. */
function dayOf(text: string): string | null {
  const parsed = LocalDateSchema.safeParse(text.trim());
  return parsed.success ? parsed.data : null;
}

/** The written node of a condition, or why it cannot be written. */
type Written = { readonly ok: true; readonly node: GridFilterNode } | { readonly ok: false; readonly problem: DraftProblem };

/** A node, written. */
function wrote(node: GridFilterNode): Written {
  return { ok: true, node };
}

/** A problem, written. */
function failed(problem: DraftProblem): Written {
  return { ok: false, problem };
}

/** An instant day condition, written in the viewer's zone. */
function writeDays(condition: DraftCondition, context: DraftContext): Written {
  const from = dayOf(condition.value);
  if (from === null) return failed(condition.value.trim() === "" ? "missing-value" : "invalid-day");
  if (condition.operator !== "days") {
    const comparison: GridDayComparison =
      condition.operator === "notOn"
        ? "notOn"
        : condition.operator === "before"
          ? "before"
          : condition.operator === "onOrAfter"
            ? "onOrAfter"
            : "on";
    const node = gridInstantDayFilter(condition.field, comparison, from, context.timeZone);
    return node.ok ? wrote(node.value) : failed("invalid-day");
  }
  const to = dayOf(condition.to);
  if (to === null) return failed(condition.to.trim() === "" ? "missing-value" : "invalid-day");
  const node = gridInstantDayRangeFilter(condition.field, from, to, context.timeZone);
  return node.ok ? wrote(node.value) : failed(node.error.code === "invalid-range" ? "invalid-range" : "invalid-day");
}

/** An operand, or why there is none. */
type Operand<TValue> = { readonly ok: true; readonly value: TValue } | { readonly ok: false; readonly problem: DraftProblem };

/** A typed number operand. */
function numberOperand(text: string): Operand<number> {
  const value = numberOf(text);
  return value === null ? { ok: false, problem: text.trim() === "" ? "missing-value" : "invalid-number" } : { ok: true, value };
}

/** A picked day operand, `YYYY-MM-DD`. */
function dayOperand(text: string): Operand<string> {
  const value = dayOf(text);
  return value === null ? { ok: false, problem: text.trim() === "" ? "missing-value" : "invalid-day" } : { ok: true, value };
}

/** A typed text operand, trimmed. */
function textOperand(text: string): Operand<string> {
  const value = text.trim();
  return value === "" ? { ok: false, problem: "missing-value" } : { ok: true, value };
}

/** One operand as its kind holds it: a number, a day, or text. */
function operandOf(kind: GridFieldKind, text: string): Operand<string | number> {
  if (kind === "number") return numberOperand(text);
  return kind === "date" ? dayOperand(text) : textOperand(text);
}

/** A range of two operands of one kind, low to high, or why it is not one. */
function rangeOf(kind: GridFieldKind, low: string, high: string): Operand<readonly [string | number, string | number]> {
  const pair = (
    from: Operand<number> | Operand<string>,
    to: Operand<number> | Operand<string>,
    ordered: boolean,
  ): Operand<readonly [string | number, string | number]> => {
    if (!from.ok) return from;
    if (!to.ok) return to;
    return ordered ? { ok: true, value: [from.value, to.value] } : { ok: false, problem: "invalid-range" };
  };
  if (kind === "number") {
    const from = numberOperand(low);
    const to = numberOperand(high);
    return pair(from, to, !from.ok || !to.ok || from.value <= to.value);
  }
  const from = dayOperand(low);
  const to = dayOperand(high);
  return pair(from, to, !from.ok || !to.ok || from.value <= to.value);
}

/** The option values ticked, as the field's options hold them. */
function pickedValues(condition: DraftCondition, field: FilterBuilderField): readonly (string | number)[] {
  return field.options
    .filter((option: GridFieldOption): boolean => condition.values.includes(textOf(option.value)))
    .map((option: GridFieldOption): string | number => option.value);
}

/** A condition, written as the contract's condition. */
function writeCondition(condition: DraftCondition, field: FilterBuilderField, context: DraftContext): Written {
  const { field: id, operator } = condition;
  switch (operator) {
    case "isEmpty":
    case "isNotEmpty":
      return wrote({ kind: "condition", field: id, operator });
    case "on":
    case "notOn":
    case "before":
    case "onOrAfter":
    case "days":
      return writeDays(condition, context);
    case "in":
    case "notIn": {
      const values = pickedValues(condition, field);
      return values.length === 0 ? failed("no-options") : wrote({ kind: "condition", field: id, operator, values: [...values] });
    }
    case "between": {
      const range = rangeOf(field.kind, condition.value, condition.to);
      if (!range.ok) return failed(range.problem);
      const [from, to] = range.value;
      return wrote({ kind: "condition", field: id, operator, from, to });
    }
    case "eq":
    case "neq": {
      if (field.kind === "boolean") {
        return condition.value === ""
          ? failed("missing-value")
          : wrote({ kind: "condition", field: id, operator, value: condition.value === "true" });
      }
      const value = operandOf(field.kind, condition.value);
      return value.ok ? wrote({ kind: "condition", field: id, operator, value: value.value }) : failed(value.problem);
    }
    case "lt":
    case "lte":
    case "gt":
    case "gte": {
      const value = operandOf(field.kind, condition.value);
      return value.ok ? wrote({ kind: "condition", field: id, operator, value: value.value }) : failed(value.problem);
    }
    case "contains":
    case "notContains":
    case "startsWith":
    case "endsWith": {
      const value = operandOf("text", condition.value);
      return value.ok ? wrote({ kind: "condition", field: id, operator, value: textOf(value.value) }) : failed(value.problem);
    }
  }
}

/** A draft group, written, collecting every problem by key. */
function writeGroup(group: DraftGroup, context: DraftContext, problems: Map<string, DraftProblem>): GridFilterGroup | null {
  const children = group.children.flatMap((child: DraftNode): GridFilterNode[] => {
    const written = writeNode(child, context, problems);
    return written === null ? [] : [written];
  });
  return children.length === 0 ? null : { kind: "group", combinator: group.combinator, children };
}

/** A draft node, written, or `null` with its problem recorded. */
function writeNode(node: DraftNode, context: DraftContext, problems: Map<string, DraftProblem>): GridFilterNode | null {
  if (node.kind === "kept") return node.node;
  if (node.kind === "group") return writeGroup(node, context, problems);
  const field = fieldOf(context, node.field);
  const written = field === undefined ? failed("missing-value") : writeCondition(node, field, context);
  if (written.ok) return written.node;
  problems.set(node.key, written.problem);
  return null;
}

/**
 * The draft as a filter, or every condition that still needs something. Groups are written as the person built them, so
 * a reopened filter shows the same groups (and its day filters read back as days); a group left empty is dropped.
 */
export function writeFilterDraft(draft: FilterDraft, context: DraftContext): DraftWriting {
  const problems = new Map<string, DraftProblem>();
  const written = writeGroup(draft.root, context, problems);
  return problems.size > 0 ? { ok: false, problems } : { ok: true, filter: written };
}

/** How many conditions the draft holds, a kept part being one. */
export function countDraftConditions(node: DraftNode): number {
  if (node.kind === "condition") return 1;
  if (node.kind === "kept") return 1;
  return node.children.reduce((sum: number, child: DraftNode): number => sum + countDraftConditions(child), 0);
}

/** What may be added to a group at `depth` (the root is depth 1) of a draft. */
export interface DraftRoom {
  readonly condition: boolean;
  readonly group: boolean;
  /** Why nothing more fits: the group is full, or the filter holds the most conditions it may. */
  readonly reason: "group-full" | "filter-full" | null;
}

/** What fits in `group` at `depth`, under the contract's bounds. A new group needs a level below for its condition. */
export function draftRoom(draft: FilterDraft, group: DraftGroup, depth: number): DraftRoom {
  const groupFull = group.children.length >= GRID_FILTER_MAX_CHILDREN;
  const filterFull = countDraftConditions(draft.root) >= GRID_FILTER_MAX_CONDITIONS;
  const room = !groupFull && !filterFull;
  return {
    condition: room,
    group: room && depth < GRID_FILTER_MAX_DEPTH,
    reason: groupFull ? "group-full" : filterFull ? "filter-full" : null,
  };
}

/** The tree with the group `key` changed by `change`; other nodes are kept as they are. */
function mapGroup(node: DraftGroup, key: string, change: (group: DraftGroup) => DraftGroup): DraftGroup {
  if (node.key === key) return change(node);
  return {
    ...node,
    children: node.children.map((child: DraftNode): DraftNode => (child.kind === "group" ? mapGroup(child, key, change) : child)),
  };
}

/** The tree without the node `key`. */
function without(node: DraftGroup, key: string): DraftGroup {
  return {
    ...node,
    children: node.children.flatMap((child: DraftNode): DraftNode[] => {
      if (child.key === key) return [];
      return [child.kind === "group" ? without(child, key) : child];
    }),
  };
}

/** The tree with the condition `key` changed by `change`. */
function mapCondition(node: DraftGroup, key: string, change: (condition: DraftCondition) => DraftCondition): DraftGroup {
  return {
    ...node,
    children: node.children.map((child: DraftNode): DraftNode => {
      if (child.kind === "group") return mapCondition(child, key, change);
      return child.kind === "condition" && child.key === key ? change(child) : child;
    }),
  };
}

/** An edit a person makes to the draft. */
export type DraftEdit =
  | { readonly type: "add-condition"; readonly groupKey: string; readonly field: FilterBuilderField }
  | { readonly type: "add-group"; readonly groupKey: string; readonly field: FilterBuilderField }
  | { readonly type: "remove"; readonly key: string }
  | { readonly type: "set-combinator"; readonly groupKey: string; readonly combinator: GridFilterCombinator }
  | { readonly type: "set-field"; readonly key: string; readonly field: FilterBuilderField }
  | { readonly type: "set-operator"; readonly key: string; readonly operator: FilterBuilderOperator }
  | {
      readonly type: "set-operand";
      readonly key: string;
      readonly value?: string;
      readonly to?: string;
      readonly values?: readonly string[];
    }
  | { readonly type: "clear" };

/**
 * The draft after `edit`. Adding a group adds it with one blank condition, since an empty group means nothing; a new
 * field starts a blank condition of that field's kind; a new operator keeps what was typed when the kinds agree.
 */
export function editFilterDraft(draft: FilterDraft, edit: DraftEdit): FilterDraft {
  switch (edit.type) {
    case "add-condition": {
      const { key, nextKey } = keyed(draft.nextKey);
      const condition = blankCondition(edit.field, key);
      return {
        nextKey,
        root: mapGroup(draft.root, edit.groupKey, (group) => ({ ...group, children: [...group.children, condition] })),
      };
    }
    case "add-group": {
      const group = keyed(draft.nextKey);
      const first = keyed(group.nextKey);
      const added: DraftGroup = {
        kind: "group",
        key: group.key,
        combinator: "and",
        children: [blankCondition(edit.field, first.key)],
      };
      return {
        nextKey: first.nextKey,
        root: mapGroup(draft.root, edit.groupKey, (parent) => ({ ...parent, children: [...parent.children, added] })),
      };
    }
    case "remove":
      return { ...draft, root: without(draft.root, edit.key) };
    case "set-combinator":
      return { ...draft, root: mapGroup(draft.root, edit.groupKey, (group) => ({ ...group, combinator: edit.combinator })) };
    case "set-field":
      return { ...draft, root: mapCondition(draft.root, edit.key, (condition) => blankCondition(edit.field, condition.key)) };
    case "set-operator":
      return { ...draft, root: mapCondition(draft.root, edit.key, (condition) => ({ ...condition, operator: edit.operator })) };
    case "set-operand":
      return {
        ...draft,
        root: mapCondition(draft.root, edit.key, (condition) => ({
          ...condition,
          value: edit.value ?? condition.value,
          to: edit.to ?? condition.to,
          values: edit.values ?? condition.values,
        })),
      };
    case "clear":
      return { ...draft, root: { ...draft.root, children: [] } };
  }
}
