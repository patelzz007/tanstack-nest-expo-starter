"use client";

import * as React from "react";
import { useContext } from "react";
import { z } from "zod";

/** The density of the combobox. */
export const comboboxSizeSchema = z.enum(["sm", "default", "lg"]);

/** Validates the label of a chip — used to derive a default remove aria-label. */
export const comboboxChipLabelSchema = z.string();

/** Validates a combobox value in form flows. */
export const comboboxChipValueSchema = z.string();

export type ComboboxSize = z.infer<typeof comboboxSizeSchema>;

/**
 * The list's max height, hoisted into a CSS custom property.
 * The calc is evaluated once by the browser instead of per list element, and
 * consumers can override `--combobox-list-max-h` at their own scope.
 */
/** CSS custom properties are kebab-case by spec, so the key is declared via `Record` rather than a property signature. */
export type ComboboxListMaxHeightStyle = React.CSSProperties & Readonly<Record<"--combobox-list-max-h", string>>;

export const comboboxListMaxHeightStyle: ComboboxListMaxHeightStyle = {
  "--combobox-list-max-h": "min(calc(var(--spacing-72) - var(--spacing-9)), calc(var(--available-height) - var(--spacing-9)))",
};

/** Every user-facing string the Combobox parts render. The Root's `labels` replaces them; a part-level prop still wins. */
export interface ComboboxLabels {
  /** Accessible name of the chevron toggle (`ComboboxTrigger`). */
  readonly openOptions: string;
  /** Accessible name of the clear (x) button (`ComboboxClear`). */
  readonly clearSelection: string;
  /** Accessible name of the selection-reset button (`ComboboxClearAll`). */
  readonly clearAll: string;
  /** The spinner row shown while options load (`ComboboxList`). */
  readonly loading: string;
  /** The zero-result message (`ComboboxEmpty`). */
  readonly empty: string;
  /** Accessible name of the collapsed "+N" chip (`ComboboxChips`). */
  readonly moreSelected: string;
  /** Accessible name of a chip's remove button, given the chip's text (`ComboboxChip`). */
  readonly removeOption: (label: string) => string;
  /** Accessible name of a chip's remove button when the chip has no plain-text label. */
  readonly removeOptionFallback: string;
  /** Live-region announcement of the selection count. */
  readonly selectedCount: (count: number) => string;
}

export const DEFAULT_COMBOBOX_LABELS: ComboboxLabels = {
  openOptions: "Open options",
  clearSelection: "Clear selection",
  clearAll: "Clear all",
  loading: "Loading options…",
  empty: "No results found",
  moreSelected: "More selected options",
  removeOption: (label) => `Remove ${label}`,
  removeOptionFallback: "Remove option",
  selectedCount: (count) => `${String(count)} selected`,
};

export interface ComboboxContextValue {
  readonly size: ComboboxSize;
  readonly loading: boolean;
  readonly invalid: boolean;
  /** Cap on visible chips — set on the Root, consumed by `ComboboxChips`. */
  readonly maxChips: number | undefined;
  /** The Root's copy, for every part. */
  readonly labels: ComboboxLabels;
  /** Registers the rendered input so the Root's shortcut handler can focus it. */
  readonly registerInput: (node: HTMLInputElement | null) => void;
}

export const ComboboxContext = React.createContext<ComboboxContextValue | null>(null);

export function useComboboxContext(): ComboboxContextValue {
  const context = useContext(ComboboxContext);
  if (context === null) {
    throw new Error("Combobox parts must be rendered inside <Combobox>.");
  }
  return context;
}

/** The Root's copy, or the English default for a part rendered outside a `<Combobox>` (such as `ComboboxClearAll`). */
export function useComboboxLabels(): ComboboxLabels {
  return useContext(ComboboxContext)?.labels ?? DEFAULT_COMBOBOX_LABELS;
}

/** Reads a chip's plain-text child for the default remove label (rule 13). */
export function extractStringChild(children: React.ReactNode): string | undefined {
  const parsed = comboboxChipLabelSchema.safeParse(children);
  return parsed.success ? parsed.data : undefined;
}

/** A ref for the element the popup should line up with (the chips field in multiple mode). */
export function useComboboxAnchor(): React.RefObject<HTMLDivElement | null> {
  return React.useRef<HTMLDivElement | null>(null);
}
