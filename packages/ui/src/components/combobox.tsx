// The Base UI Combobox with the kit's additions: a `size` shared by the field and its chips, a `loading` row,
// an imperative `ref`, a keyboard `shortcut`, a `maxSelected` guard, debounced search (`debounceMs`) and a
// screen-reader announcement of the selection count. Values, options and copy arrive through props.
"use client";

import { Combobox as ComboboxPrimitive } from "@base-ui/react";
import { isBrowserRuntime } from "@repo/ui-kit-logic";
import { useUiKitLabels } from "@repo/ui/components/ui-kit-labels-provider";
import { matchesShortcut, parseShortcut } from "@repo/ui/lib/core/shortcut";
import * as React from "react";
import { useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from "react";
import { z } from "zod";

import {
  ComboboxContext,
  DEFAULT_COMBOBOX_LABELS,
  type ComboboxContextValue,
  type ComboboxLabels,
  type ComboboxSize,
} from "./combobox-context";

// ── Imperative ref API ─────────────────────────────

export interface ComboboxRef {
  /** Focuses the combobox input (and, on focus, base-ui opens the popup). */
  focus(): void;
  /**
   * Programmatically opens the popup. In *uncontrolled* open mode this forces
   * the popup open; in *controlled* open mode (`open` prop set) this only
   * focuses — drive the popup through `open`/`onOpenChange` instead.
   */
  open(): void;
  /** Programmatically closes the popup (uncontrolled open mode only). */
  close(): void;
}

/** The exact `onValueChange` signature base-ui expects (avoids a re-derivation mismatch). */
type ComboboxValueChange<Value, Multiple extends boolean | undefined = false> = NonNullable<
  ComboboxPrimitive.Root.Props<Value, Multiple>["onValueChange"]
>;

/** Narrows a combobox value to the list a `multiple` combobox holds. */
function isSelectionList<Value>(value: Value | readonly Value[] | null | undefined): value is readonly Value[] {
  return z.instanceof(Array).safeParse(value).success;
}

/** How many options a combobox value selects: an array's length, one for a single value, none for `null`/`undefined`. */
export function countSelection<Value>(value: Value | readonly Value[] | null | undefined): number {
  if (isSelectionList(value)) {
    return value.length;
  }
  return value === null || value === undefined ? 0 : 1;
}

// ── Root ────────────────────────────────────────────────────────────────────

export interface ComboboxProps<Value, Multiple extends boolean | undefined = false> extends ComboboxPrimitive.Root.Props<
  Value,
  Multiple
> {
  /** The imperative handle. */
  readonly ref?: React.Ref<ComboboxRef>;
  /** Density of the input group, chips and items. */
  readonly size?: ComboboxSize;
  /** Show a spinner row inside the list while options load. */
  readonly loading?: boolean;
  /** Keyboard shortcut that opens the popup and focuses the input, e.g. "⌘K". */
  readonly shortcut?: string;
  /** When set (multiple mode), further picks are blocked once reached. */
  readonly maxSelected?: number;
  /** Called when a selection is blocked by `maxSelected`. */
  readonly onMaxSelectedReached?: (max: number) => void;
  /** Cap on visible chips in multi-select mode — extras collapse into a "+N more" chip. */
  readonly maxChips?: number;
  /** Accessible name for the region when there is no visible label. */
  readonly ariaLabel?: string;
  /** Debounce `onInputValueChange` by N ms — for server-side search. */
  readonly debounceMs?: number;
  /** Validation state — threads to the input group as `aria-invalid` (form validation). */
  readonly invalid?: boolean;
  /** The copy of every part and of the live region; English by default. Part-level props still override. */
  readonly labels?: ComboboxLabels | undefined;
}

/**
 * The combobox root. Renders no DOM element itself — it owns the state and
 * threads a config context into the parts. Uses React 19's ref-as-a-prop for
 * the generic handle (a generic forwardRef would lose its type parameters).
 *
 * Remote-search tips (props pass straight through to base-ui):
 * - pass `itemToStringLabel={(value) => label}` so the input shows the human
 *   label after a pick instead of the raw value (e.g. "JavaScript" not "js");
 * - pass `filter={null}` to disable base-ui's client-side filtering — the
 *   remote layer owns filtering, otherwise server results get re-filtered
 *   against the stale input text on reopen;
 * - drive `onInputValueChange` + `loading` for the async fetch itself.
 */
function Combobox<Value, Multiple extends boolean | undefined = false>({
  ref,
  size = "default",
  loading = false,
  shortcut,
  maxSelected,
  maxChips,
  onMaxSelectedReached,
  ariaLabel,
  debounceMs,
  invalid = false,
  labels: labelsProp,
  open: openProp,
  defaultOpen = false,
  onOpenChange: onOpenChangeProp,
  onValueChange: onValueChangeProp,
  onInputValueChange: onInputValueChangeProp,
  ...props
}: ComboboxProps<Value, Multiple>): React.JSX.Element {
  const labels = useUiKitLabels("combobox", DEFAULT_COMBOBOX_LABELS, labelsProp);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const debounceTimerRef = useRef<number | null>(null);
  const [openState, setOpenState] = useState<boolean>(defaultOpen);
  const isOpenControlled = openProp !== undefined;

  // selection-count live region (announced to screen readers).
  // Controlled: derived from `value` on every render, so a parent-side change
  // (reset, programmatic pick) is announced too. Uncontrolled: base-ui owns the
  // value, so the count follows `defaultValue` and then each change it reports.
  const [uncontrolledSelectionCount, setUncontrolledSelectionCount] = useState<number>(() => countSelection(props.defaultValue));
  const selectionCount = props.value === undefined ? uncontrolledSelectionCount : countSelection(props.value);

  const registerInput = useCallback((node: HTMLInputElement | null): void => {
    inputRef.current = node;
  }, []);

  // `maxSelected` guard: in multiple mode the value is an array —
  // veto the pick via `details.cancel()` when the cap is exceeded. `cancel()`
  // reverts base-ui's internal store, so the guard works in *both* controlled
  // and uncontrolled mode (without it, uncontrolled picks would still land).
  // Typed with the exact base-ui signature so the generics stay in sync.
  const handleValueChange: ComboboxValueChange<Value, Multiple> = useCallback(
    (value, details) => {
      if (maxSelected !== undefined && countSelection(value) > maxSelected) {
        details.cancel();
        onMaxSelectedReached?.(maxSelected);
        return;
      }
      onValueChangeProp?.(value, details);
      if (!details.isCanceled) {
        setUncontrolledSelectionCount(countSelection(value));
      }
    },
    [maxSelected, onMaxSelectedReached, onValueChangeProp],
  );

  // debounce the input-change notification. The timer is cleared on
  // every keystroke and on unmount — no stale timeouts after unmount.
  const handleInputValueChange = useCallback(
    (value: string, details: ComboboxPrimitive.Root.ChangeEventDetails): void => {
      if (debounceMs === undefined || debounceMs <= 0) {
        onInputValueChangeProp?.(value, details);
        return;
      }
      if (debounceTimerRef.current !== null) {
        window.clearTimeout(debounceTimerRef.current);
      }
      debounceTimerRef.current = window.setTimeout((): void => {
        debounceTimerRef.current = null;
        onInputValueChangeProp?.(value, details);
      }, debounceMs);
    },
    [debounceMs, onInputValueChangeProp],
  );

  // clear a pending debounce on unmount.
  useEffect(() => {
    return (): void => {
      if (debounceTimerRef.current !== null) {
        window.clearTimeout(debounceTimerRef.current);
      }
    };
  }, []);

  const handleOpenChange = useCallback(
    (open: boolean, details: ComboboxPrimitive.Root.OpenChangeEventDetails): void => {
      onOpenChangeProp?.(open, details);
      if (!isOpenControlled && !details.isCanceled) {
        setOpenState(open);
      }
    },
    [isOpenControlled, onOpenChangeProp],
  );

  const open = isOpenControlled ? openProp : openState;

  const focus = useCallback((): void => {
    inputRef.current?.focus();
  }, []);

  const openCombobox = useCallback((): void => {
    focus();
    if (!isOpenControlled) {
      setOpenState(true);
    }
  }, [focus, isOpenControlled]);

  const close = useCallback((): void => {
    if (!isOpenControlled) {
      setOpenState(false);
    }
  }, [isOpenControlled]);

  useImperativeHandle(
    ref,
    (): ComboboxRef => ({
      focus,
      open: openCombobox,
      close,
    }),
    [focus, openCombobox, close],
  );

  // Keyboard shortcut: a window-level listener that opens the
  // popup and focuses the input. Effects never run during SSR, and the
  // listener is removed on unmount — no leaked global handlers.
  useEffect(() => {
    if (!isBrowserRuntime() || shortcut === undefined) {
      return;
    }
    const spec = parseShortcut(shortcut);
    if (spec === undefined) {
      return;
    }
    const onKeyDown = (event: KeyboardEvent): void => {
      if (matchesShortcut(event, spec)) {
        event.preventDefault();
        openCombobox();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return (): void => {
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [shortcut, openCombobox]);

  const contextValue = useMemo<ComboboxContextValue>(
    () => ({ size, loading, invalid, maxChips, labels, registerInput }),
    [size, loading, invalid, maxChips, labels, registerInput],
  );

  return (
    <ComboboxContext.Provider value={contextValue}>
      <ComboboxPrimitive.Root
        aria-label={ariaLabel}
        open={open}
        onOpenChange={handleOpenChange}
        onValueChange={handleValueChange}
        onInputValueChange={handleInputValueChange}
        {...props}
      />
      {/* Feature 20: sr-only selection-count announcement (multi-select). */}
      <span aria-live="polite" data-slot="combobox-live-region" className="sr-only">
        {labels.selectedCount(selectionCount)}
      </span>
    </ComboboxContext.Provider>
  );
}

export {
  ComboboxChip,
  ComboboxChips,
  ComboboxChipsInput,
  ComboboxClear,
  ComboboxClearAll,
  ComboboxCollection,
  ComboboxContent,
  ComboboxCreate,
  ComboboxEmpty,
  ComboboxGroup,
  ComboboxInput,
  ComboboxItem,
  ComboboxLabel,
  ComboboxList,
  ComboboxLoading,
  ComboboxSeparator,
  ComboboxTrigger,
  ComboboxValue,
} from "./combobox-parts";

export type { ComboboxValueProps } from "./combobox-parts";

export {
  comboboxChipLabelSchema,
  comboboxChipValueSchema,
  comboboxSizeSchema,
  useComboboxAnchor,
  type ComboboxLabels,
  type ComboboxSize,
} from "./combobox-context";

export { Combobox };
