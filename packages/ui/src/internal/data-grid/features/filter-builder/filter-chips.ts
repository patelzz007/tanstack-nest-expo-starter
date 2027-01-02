// What a grid is filtered by, as chips (#51, FIL-015): one per condition, however deep, plus one for the search, each
// with the path that removes it. A day filter on an instant column (the two or three bounds the day builders write)
// is one chip that reads as the day picked in the viewer's zone, not as bounds on epoch milliseconds (ADR-0038). Values
// stay values here (numbers, days, instants, option labels); the component formats them in the viewer's locale.

import { type GridFieldKind, type GridFilterGroup, type GridFilterNode, gridConditionOperands } from "@repo/contracts";
import { readGridInstantDayFilter, removeGridFilterAt } from "@repo/ui-kit-logic";
import { z } from "zod";

import { dayOperatorOf, type FilterBuilderField, type FilterBuilderOperator } from "./filter-draft";

/** One value of a chip, ready to format. */
export type FilterChipValue =
  | { readonly kind: "text"; readonly text: string }
  | { readonly kind: "number"; readonly value: number }
  | { readonly kind: "boolean"; readonly value: boolean }
  /** A calendar day, `YYYY-MM-DD`. */
  | { readonly kind: "day"; readonly day: string }
  /** An instant, epoch milliseconds. */
  | { readonly kind: "instant"; readonly value: number }
  /** An option of an enum or multi-select column, by its label. */
  | { readonly kind: "option"; readonly label: string };

/** A chip of one condition, or of one day filter. */
export interface FilterConditionChip {
  readonly kind: "condition";
  /** Unique among the chips of one filter: the path, joined, or "root" for a root that is one day filter. */
  readonly key: string;
  /** Indices from the root group; empty for a root that is one day filter. */
  readonly path: readonly number[];
  readonly fieldLabel: string;
  readonly fieldKind: GridFieldKind | null;
  readonly operator: FilterBuilderOperator;
  readonly values: readonly FilterChipValue[];
}

/** The chip of the global search. */
export interface FilterSearchChip {
  readonly kind: "search";
  readonly key: "search";
  readonly search: string;
}

export type FilterChip = FilterConditionChip | FilterSearchChip;

const BooleanSchema = z.boolean();
const NumberSchema = z.number();

/**
 * A value of a condition on `field`, as a chip shows it. Options are matched as text, so a number or boolean a select
 * filter keeps (`2`, `false`) finds its option (`"2"`, `"false"`).
 */
function chipValue(value: string | number | boolean, field: FilterBuilderField | undefined): FilterChipValue {
  const option = field?.options.find((candidate): boolean => String(candidate.value) === String(value));
  if (option !== undefined) return { kind: "option", label: option.label };
  const flag = BooleanSchema.safeParse(value);
  if (flag.success) return { kind: "boolean", value: flag.data };
  const number = NumberSchema.safeParse(value);
  if (number.success)
    return field?.kind === "instant" ? { kind: "instant", value: number.data } : { kind: "number", value: number.data };
  const text = String(value);
  return field?.kind === "date" ? { kind: "day", day: text } : { kind: "text", text };
}

/** What the walk needs. */
interface ChipContext {
  readonly fields: readonly FilterBuilderField[];
  readonly timeZone: string;
}

/** The field with id `id`. */
function fieldOf(context: ChipContext, id: string): FilterBuilderField | undefined {
  return context.fields.find((field: FilterBuilderField): boolean => field.id === id);
}

/** The key of a chip at `path`. */
function keyOf(path: readonly number[]): string {
  return path.length === 0 ? "root" : path.join(".");
}

/** The chip of a day filter at `path`, or `null` when `node` is not one. */
function dayChip(node: GridFilterNode, path: readonly number[], context: ChipContext): FilterConditionChip | null {
  const reading = readGridInstantDayFilter(node, context.timeZone);
  if (reading === null) return null;
  const fieldLabel = fieldOf(context, reading.field)?.label ?? reading.field;
  const base = {
    kind: "condition",
    key: keyOf(path),
    path,
    fieldLabel,
    fieldKind: "instant",
  } satisfies Partial<FilterConditionChip>;
  if (reading.kind === "day")
    return { ...base, operator: dayOperatorOf(reading.comparison), values: [{ kind: "day", day: reading.day }] };
  return {
    ...base,
    operator: "days",
    values: [
      { kind: "day", day: reading.from },
      { kind: "day", day: reading.to },
    ],
  };
}

/** The chips of `node` at `path`, in reading order. */
function nodeChips(node: GridFilterNode, path: readonly number[], context: ChipContext): FilterConditionChip[] {
  const day = dayChip(node, path, context);
  if (day !== null) return [day];
  if (node.kind === "group") {
    return node.children.flatMap((child: GridFilterNode, index: number): FilterConditionChip[] =>
      nodeChips(child, [...path, index], context),
    );
  }
  const field = fieldOf(context, node.field);
  return [
    {
      kind: "condition",
      key: keyOf(path),
      path,
      fieldLabel: field?.label ?? node.field,
      fieldKind: field?.kind ?? null,
      operator: node.operator,
      values: gridConditionOperands(node).map((value): FilterChipValue => chipValue(value, field)),
    },
  ];
}

/** The chips of a filter and search: the search first, then each condition (or day filter) in reading order. */
export function filterChipsOf(
  filter: GridFilterGroup | null,
  search: string,
  fields: readonly FilterBuilderField[],
  timeZone: string,
): FilterChip[] {
  const searchChips: FilterChip[] = search.trim() === "" ? [] : [{ kind: "search", key: "search", search }];
  return filter === null ? searchChips : [...searchChips, ...nodeChips(filter, [], { fields, timeZone })];
}

/** The filter without a chip's condition; a group left empty goes with it, and nothing left is `null`. */
export function filterWithoutChip(filter: GridFilterGroup | null, chip: FilterConditionChip): GridFilterGroup | null {
  return chip.path.length === 0 ? null : removeGridFilterAt(filter, chip.path);
}
