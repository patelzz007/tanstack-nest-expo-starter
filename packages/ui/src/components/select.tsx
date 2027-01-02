// The Base UI Select with the kit's additions: a `size` shared by the trigger and items, a `loading` row, an
// imperative `ref`, a keyboard `shortcut` and a screen-reader announcement of the selection. `items` (every
// value with its label) is required: the options are mounted only while the list is open, so it is how the closed
// trigger shows a label instead of a raw value.
"use client";

import { Select as SelectPrimitive } from "@base-ui/react/select";
import { isBrowserRuntime } from "@repo/ui-kit-logic";
import { useUiKitLabels } from "@repo/ui/components/ui-kit-labels-provider";
import { matchesShortcut, parseShortcut } from "@repo/ui/lib/core/shortcut";
import * as React from "react";
import { useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from "react";

import {
  DEFAULT_SELECT_LABELS,
  describeSelection,
  SelectContext,
  type SelectContextValue,
  type SelectLabels,
  type SelectOption,
  type SelectSize,
} from "./select-context";

// ── Imperative ref API ─────────────────────────────

export interface SelectRef {
  /** Focuses the select trigger. */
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

// ── Root ────────────────────────────────────────────────────────────────────

export interface SelectProps<Value, Multiple extends boolean | undefined = false> extends Omit<
  SelectPrimitive.Root.Props<Value, Multiple>,
  "items"
> {
  /**
   * Every option's value and human label — required. base-ui renders the
   * `SelectItem`s only while the popup is open, so this list is what the
   * closed trigger (`SelectValue`), the live region and typeahead read the
   * selected option's label from. Map the same options array into both
   * `items` and the `SelectItem` children so the two can never disagree.
   */
  readonly items: readonly SelectOption<Value>[];
  /** The imperative handle. */
  readonly ref?: React.Ref<SelectRef>;
  /** Density of the trigger and items. */
  readonly size?: SelectSize;
  /** Show a spinner row inside the list while options load. */
  readonly loading?: boolean;
  /** Keyboard shortcut that opens the popup and focuses the trigger, e.g. "⌘K". */
  readonly shortcut?: string;
  /** Accessible name for the trigger when there is no visible label. */
  readonly ariaLabel?: string;
  /** Validation state — threads to the trigger as `aria-invalid` for form validation. */
  readonly invalid?: boolean;
  /** The copy of every part and of the live region; English by default. Part-level props still override. */
  readonly labels?: SelectLabels | undefined;
  /**
   * Whether the Select says the picked option through its own polite live region (on by default). Pass `false`
   * only inside a component that already owns the page's one live region for its own changes, as the DataTable does:
   * the picked label still shows on the trigger, which a screen reader reads as focus returns to it.
   */
  readonly announce?: boolean | undefined;
}

/**
 * The select root. Renders no DOM element itself — it owns the state and
 * threads a config context into the parts. Uses React 19's ref-as-a-prop for
 * the generic handle (a generic forwardRef would lose its type parameters).
 *
 * `items` passes straight through to base-ui, which resolves the selected
 * value's label from it (value "js" shows "JavaScript"). `itemToStringLabel`
 * is base-ui's escape hatch for object values and, when set, wins over
 * `items` — both feed the live region through `describeSelection`.
 */
function Select<Value, Multiple extends boolean | undefined = false>({
  ref,
  size = "default",
  loading = false,
  shortcut,
  ariaLabel,
  invalid = false,
  labels: labelsProp,
  announce = true,
  open: openProp,
  defaultOpen = false,
  onOpenChange: onOpenChangeProp,
  onValueChange: onValueChangeProp,
  items,
  itemToStringLabel,
  ...props
}: SelectProps<Value, Multiple>): React.JSX.Element {
  const labels = useUiKitLabels("select", DEFAULT_SELECT_LABELS, labelsProp);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const [openState, setOpenState] = useState<boolean>(defaultOpen);
  const isOpenControlled = openProp !== undefined;

  // sr-only selection announcement.
  const [liveLabel, setLiveLabel] = useState<string>("");

  const registerTrigger = useCallback((node: HTMLButtonElement | null): void => {
    triggerRef.current = node;
  }, []);

  const handleValueChange: NonNullable<SelectPrimitive.Root.Props<Value, Multiple>["onValueChange"]> = useCallback(
    (value, details) => {
      onValueChangeProp?.(value, details);
      if (announce && !details.isCanceled) {
        setLiveLabel(describeSelection(value, items, itemToStringLabel, labels));
      }
    },
    [announce, items, itemToStringLabel, labels, onValueChangeProp],
  );

  const handleOpenChange = useCallback(
    (open: boolean, details: SelectPrimitive.Root.OpenChangeEventDetails): void => {
      onOpenChangeProp?.(open, details);
      if (!isOpenControlled && !details.isCanceled) {
        setOpenState(open);
      }
    },
    [isOpenControlled, onOpenChangeProp],
  );

  const open = isOpenControlled ? openProp : openState;

  const focus = useCallback((): void => {
    triggerRef.current?.focus();
  }, []);

  const openSelect = useCallback((): void => {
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
    (): SelectRef => ({
      focus,
      open: openSelect,
      close,
    }),
    [focus, openSelect, close],
  );

  // Keyboard shortcut: a window-level listener that opens the
  // popup and focuses the trigger. Effects never run during SSR, and the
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
        openSelect();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return (): void => {
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [shortcut, openSelect]);

  const contextValue = useMemo<SelectContextValue>(
    () => ({ size, loading, ariaLabel, invalid, labels, registerTrigger }),
    [size, loading, ariaLabel, invalid, labels, registerTrigger],
  );

  return (
    <SelectContext.Provider value={contextValue}>
      <SelectPrimitive.Root
        open={open}
        onOpenChange={handleOpenChange}
        onValueChange={handleValueChange}
        items={items}
        itemToStringLabel={itemToStringLabel}
        {...props}
      />
      {/* Feature 8: sr-only selection announcement, unless the surrounding component owns the live region. */}
      {announce ? (
        <span aria-live="polite" data-slot="select-live-region" className="sr-only">
          {liveLabel}
        </span>
      ) : null}
    </SelectContext.Provider>
  );
}

// ── A11y helper ────────────────────────────────────────────────

export interface SelectA11yContract {
  /** The trigger's role (supplied by base-ui). */
  readonly role: string;
  /** The popup type (supplied by base-ui). */
  readonly ariaHaspopup: string;
  /** The size data attribute the wrapper controls. */
  readonly dataSize: SelectSize;
}

/**
 * The computed a11y contract for a select trigger — lets tests assert the
 * wrapper-controlled attributes (data-size) alongside base-ui's own
 * (role/aria-haspopup) without hardcoding strings in the test.
 */
export function selectA11yProps(size: SelectSize): SelectA11yContract {
  return { role: "combobox", ariaHaspopup: "listbox", dataSize: size };
}

export {
  SelectArrow,
  SelectChip,
  SelectChips,
  SelectClear,
  SelectClearAll,
  SelectContent,
  SelectEmpty,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectScrollDownButton,
  SelectScrollUpButton,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
} from "./select-parts";

export { selectSizeSchema, type SelectLabels, type SelectOption } from "./select-context";

export { Select };
