"use client";

import * as React from "react";
import { useContext } from "react";
import { z } from "zod";

/** The density of the select. */
export const selectSizeSchema = z.enum(["sm", "default", "lg"]);

export type SelectSize = z.infer<typeof selectSizeSchema>;

/** Every user-facing string the Select parts render. The Root's `labels` replaces them; a part-level prop still wins. */
export interface SelectLabels {
  /** Accessible name of the in-trigger clear affordance (`SelectClear`). */
  readonly clearSelection: string;
  /** Accessible name of the clear-all button (`SelectClearAll`). */
  readonly clearAll: string;
  /** Accessible name of the collapsed "+N" chip (`SelectChips`). */
  readonly moreSelected: string;
  /** Accessible name of a chip's remove affordance, given the chip's value (`SelectChip`). */
  readonly removeOption: (value: string) => string;
  /** The spinner row shown while options load (`SelectContent`). */
  readonly loading: string;
  /** The zero-option message (`SelectEmpty`). */
  readonly empty: string;
  /** Live-region announcement when the selection is cleared. */
  readonly nothingSelected: string;
  /** Live-region announcement for a single selection, given its label. */
  readonly selectedOne: (label: string) => string;
  /** Live-region announcement for a multi-selection, given the count and the joined labels. */
  readonly selectedMany: (count: number, labels: string) => string;
}

export const DEFAULT_SELECT_LABELS: SelectLabels = {
  clearSelection: "Clear selection",
  clearAll: "Clear all selections",
  moreSelected: "More selected options",
  removeOption: (value) => `Remove ${value}`,
  loading: "Loading options…",
  empty: "No options",
  nothingSelected: "Nothing selected",
  selectedOne: (label) => `Selected ${label}`,
  selectedMany: (count, labels) => `${String(count)} selected: ${labels}`,
};

/** Separator between labels in the multi-selection announcement. */
const SELECTION_LABEL_SEPARATOR = ", ";

export interface SelectContextValue {
  readonly size: SelectSize;
  readonly loading: boolean;
  /** Accessible name for the trigger when there is no visible label. */
  readonly ariaLabel: string | undefined;
  /** Validation state — threads to the trigger as `aria-invalid` (form validation). */
  readonly invalid: boolean;
  /** The Root's copy, for every part. */
  readonly labels: SelectLabels;
  /** Registers the rendered trigger so the Root's shortcut handler can focus it. */
  readonly registerTrigger: (node: HTMLButtonElement | null) => void;
}

export const SelectContext = React.createContext<SelectContextValue | null>(null);

export function useSelectContext(): SelectContextValue {
  const context = useContext(SelectContext);
  if (context === null) {
    throw new Error("Select parts must be rendered inside <Select>.");
  }
  return context;
}

/** The Root's copy, or the English default for a part rendered outside a `<Select>` (such as `SelectClearAll`). */
export function useSelectLabels(): SelectLabels {
  return useContext(SelectContext)?.labels ?? DEFAULT_SELECT_LABELS;
}

/**
 * One option of a Select: the stored `value` and the human `label` shown for
 * it. The Root's `items` is a list of these — base-ui only mounts the popup
 * (and so the `SelectItem` children) while it is open, so the closed trigger,
 * the live region and typeahead can only learn an option's label from `items`.
 * Without it they fall back to the raw value (e.g. "ALL_LOCATIONS").
 */
export interface SelectOption<Value> {
  readonly value: Value;
  readonly label: string;
}

/** A value that carries its own label, which Base UI shows in the trigger. */
const LabelledValueSchema = z.object({ label: z.string() });

/**
 * The label for one selected value, resolved in base-ui's own order (see
 * `resolveSelectedLabel` in `@base-ui/react`): `itemToStringLabel`, then the
 * value's own `label`, then the matching `items` entry, then the stringified value as a last resort for a
 * value that is not among the options. Keeps the live region in lockstep with
 * what `SelectValue` renders in the trigger.
 */
export function resolveSelectOptionLabel<Value>(
  value: Value,
  items: readonly SelectOption<Value>[],
  itemToStringLabel: ((itemValue: Value) => string) | undefined,
): string {
  if (itemToStringLabel !== undefined) {
    return itemToStringLabel(value);
  }
  const labelled = LabelledValueSchema.safeParse(value);
  if (labelled.success) {
    return labelled.data.label;
  }
  return items.find((item) => Object.is(item.value, value))?.label ?? String(value);
}

/** Narrows a select value to the list a `multiple` select holds. */
function isSelectionList<Value>(value: Value | Value[] | null): value is Value[] {
  return z.instanceof(Array).safeParse(value).success;
}

/**
 * Describes a selection for the sr-only live region. Takes a plain, narrowable
 * union. Resolves each value through `resolveSelectOptionLabel` so
 * the announcement matches what the trigger shows (the label, never the raw value).
 */
export function describeSelection<Value>(
  value: Value | Value[] | null,
  items: readonly SelectOption<Value>[],
  itemToStringLabel: ((itemValue: Value) => string) | undefined,
  labels: SelectLabels,
): string {
  if (isSelectionList(value)) {
    const joined = value.map((item) => resolveSelectOptionLabel(item, items, itemToStringLabel)).join(SELECTION_LABEL_SEPARATOR);
    return labels.selectedMany(value.length, joined);
  }
  if (value == null) {
    return labels.nothingSelected;
  }
  return labels.selectedOne(resolveSelectOptionLabel(value, items, itemToStringLabel));
}
