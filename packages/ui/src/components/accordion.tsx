import { Accordion as AccordionPrimitive } from "@base-ui/react/accordion";
import {
  AccordionContext,
  type AccordionContextValue,
  accordionRootClasses,
  type AccordionSize,
  type AccordionVariant,
  type AccordionLabels,
  DEFAULT_ACCORDION_LABELS,
} from "@repo/ui/components/accordion-context";
import { useUiKitLabels } from "@repo/ui/components/ui-kit-labels-provider";
import { cn } from "cn";
import * as React from "react";
import { flushSync } from "react-dom";
import { z } from "zod";

const storedValuesSchema = z.array(z.string());

/** What a `ref` on `Accordion` exposes. */
export interface AccordionRef {
  /** Opens every item, or only the first one unless `multiple`. */
  expandAll(): void;
  /** Closes every item. */
  collapseAll(): void;
  /** Opens one item. */
  expand(value: string): void;
  /** Closes one item. */
  collapse(value: string): void;
  /** Opens a closed item and closes an open one. */
  toggle(value: string): void;
  /** The values currently open. */
  getValue(): readonly string[];
}

export interface AccordionProps extends Omit<AccordionPrimitive.Root.Props<string>, "ref"> {
  /** `default` is a divided list, `bordered` tiles, `ghost` plain rows, `flush` rows without dividers or corners. */
  readonly variant?: AccordionVariant;
  /** Density. */
  readonly size?: AccordionSize;
  /** Whether items are separated by dividers, or gaps for `bordered`. */
  readonly separated?: boolean;
  /** Whether panels animate their height. */
  readonly animate?: boolean;
  /** Keeps the open items in `sessionStorage` under this key. Uncontrolled use only. */
  readonly persistKey?: string;
  /** Opens the item whose `id` (or `value`) the URL hash names, and keeps the hash on the last opened item. */
  readonly hashSync?: boolean;
  /** Opens every item while printing, then restores. */
  readonly expandOnPrint?: boolean;
  /** Lets items be dragged into a new order. Every item needs a `value`. */
  readonly reorderable?: boolean;
  /** Receives the values in their new order after a drop or a move button. The caller reorders the items. */
  readonly onReorder?: (values: readonly string[]) => void;
  /** Replaces the move buttons' names and the announcement of a move. */
  readonly labels?: Partial<AccordionLabels> | undefined;
  /** Names the group when no visible heading does. */
  readonly ariaLabel?: string;
}

/** This accordion's own items in document order; a nested accordion's items are left out. */
function ownItems(root: HTMLDivElement | null): HTMLElement[] {
  const items = [...(root?.querySelectorAll<HTMLElement>("[data-slot='accordion-item'][data-accordion-value]") ?? [])];
  return items.filter((item) => item.closest("[data-slot='accordion']") === root);
}

function itemValue(item: HTMLElement): string {
  return String(item.dataset["accordionValue"]);
}

/** The hash that links to an item: its `id`, or its value when it has none. */
function itemAnchor(item: HTMLElement): string {
  return item.id === "" ? itemValue(item) : item.id;
}

function readStoredText(key: string): string | null {
  try {
    return window.sessionStorage.getItem(key);
  } catch {
    // Storage can be blocked.
    return null;
  }
}

/** The stored open items; nothing when there are none or the content is not a list of values. */
function parseStoredValues(stored: string | null): string[] | undefined {
  if (stored === null) {
    return undefined;
  }
  try {
    return storedValuesSchema.safeParse(JSON.parse(stored)).data;
  } catch {
    return undefined;
  }
}

/** Storage is only read for the first open items, so there is nothing to subscribe to. */
function subscribeToNothing(): () => void {
  return noop;
}

function noop(): void {}

function writeStoredValues(key: string, values: readonly string[]): void {
  try {
    window.sessionStorage.setItem(key, JSON.stringify(values));
  } catch {
    // Remembering the open items is best effort.
  }
}

/** The details handed to `onValueChange` for a change no user event caused. There is nothing to cancel. */
function programmaticChangeDetails(): AccordionPrimitive.Root.ChangeEventDetails {
  return {
    reason: "none",
    event: new Event("change"),
    cancel: noop,
    allowPropagation: noop,
    isCanceled: false,
    isPropagationAllowed: true,
    trigger: undefined,
  };
}

/**
 * A stack of expandable sections on Base UI's accordion. One item is open at a time unless `multiple`, and the value is
 * always an array. The `ref` is an `AccordionRef`.
 */
const Accordion = React.forwardRef<AccordionRef, AccordionProps>(function Accordion(
  {
    className,
    value,
    defaultValue,
    onValueChange,
    multiple = false,
    variant = "default",
    size = "default",
    separated = true,
    animate = true,
    persistKey,
    hashSync = false,
    expandOnPrint = false,
    reorderable = false,
    onReorder,
    labels: labelsOverride,
    ariaLabel,
    ...props
  },
  ref,
): React.JSX.Element {
  const labels = useUiKitLabels("accordion", DEFAULT_ACCORDION_LABELS, labelsOverride);
  const rootRef = React.useRef<HTMLDivElement | null>(null);
  const movedButtonRef = React.useRef<HTMLElement | null>(null);
  const [announcement, setAnnouncement] = React.useState("");
  const dragValueRef = React.useRef<string | null>(null);
  const isControlled = value !== undefined;
  // Read as an external store, so the server renders without it and the client restores it after hydration.
  const restoreKey = isControlled || defaultValue !== undefined ? undefined : persistKey;
  const storedText = React.useSyncExternalStore(
    subscribeToNothing,
    () => (restoreKey === undefined ? null : readStoredText(restoreKey)),
    () => null,
  );
  // Only the first `defaultValue` counts, as for any uncontrolled input.
  const [firstDefaultValue] = React.useState(defaultValue);
  const initialValue = React.useMemo(
    () => parseStoredValues(storedText) ?? firstDefaultValue ?? [],
    [storedText, firstDefaultValue],
  );
  const [internalValue, setInternalValue] = React.useState<string[]>();
  const openValues = value ?? internalValue ?? initialValue;
  const openKey = JSON.stringify(openValues);

  // The latest values and callback, for code that runs outside render.
  const valueRef = React.useRef(openValues);
  const onValueChangeRef = React.useRef(onValueChange);
  React.useLayoutEffect(() => {
    valueRef.current = openValues;
    onValueChangeRef.current = onValueChange;
  });

  /** Sets the open items from code: a controlled caller is asked, otherwise the state changes. */
  const setValue = React.useCallback(
    (next: string[]): void => {
      if (isControlled) {
        onValueChangeRef.current?.(next, programmaticChangeDetails());
        return;
      }
      valueRef.current = next;
      setInternalValue(next);
    },
    [isControlled],
  );

  const handleValueChange = (next: string[], details: AccordionPrimitive.Root.ChangeEventDetails): void => {
    onValueChange?.(next, details);
    if (!isControlled && !details.isCanceled) {
      setInternalValue(next);
    }
  };

  React.useImperativeHandle(ref, (): AccordionRef => {
    const withValue = (entry: string): string[] => (multiple ? [...new Set([...valueRef.current, entry])] : [entry]);
    const without = (entry: string): string[] => valueRef.current.filter((open) => open !== entry);
    return {
      expandAll: (): void => {
        const values = ownItems(rootRef.current).map(itemValue);
        setValue(multiple ? values : values.slice(0, 1));
      },
      collapseAll: (): void => setValue([]),
      expand: (entry: string): void => setValue(withValue(entry)),
      collapse: (entry: string): void => setValue(without(entry)),
      toggle: (entry: string): void => setValue(valueRef.current.includes(entry) ? without(entry) : withValue(entry)),
      getValue: (): readonly string[] => [...valueRef.current],
    };
  }, [multiple, setValue]);

  // Only changes are saved and written to the URL: mounting alone must not overwrite what is about to be read.
  const savedKeyRef = React.useRef(openKey);
  React.useEffect(() => {
    if (savedKeyRef.current === openKey) {
      return;
    }
    savedKeyRef.current = openKey;
    if (persistKey !== undefined && !isControlled) {
      writeStoredValues(persistKey, valueRef.current);
    }
    if (!hashSync) {
      return;
    }
    const last = valueRef.current.at(-1);
    const item = ownItems(rootRef.current).find((candidate) => itemValue(candidate) === last);
    if (item !== undefined) {
      // The router keeps its own data in the history state, so it is passed on.
      window.history.replaceState(window.history.state, "", `#${itemAnchor(item)}`);
    }
  }, [openKey, persistKey, isControlled, hashSync]);

  React.useEffect(() => {
    if (!hashSync) {
      return;
    }
    const hash = window.location.hash.slice(1);
    const item = ownItems(rootRef.current).find((candidate) => itemAnchor(candidate) === hash);
    if (item !== undefined) {
      setValue([itemValue(item)]);
    }
  }, [hashSync, setValue]);

  React.useEffect(() => {
    if (!expandOnPrint) {
      return;
    }
    let beforePrintValue: string[] | undefined;
    const beforePrint = (): void => {
      beforePrintValue = valueRef.current;
      // The panels must be in the document before the browser lays out the page for print.
      flushSync(() => setValue(ownItems(rootRef.current).map(itemValue)));
    };
    const afterPrint = (): void => {
      if (beforePrintValue !== undefined) {
        setValue(beforePrintValue);
      }
    };
    window.addEventListener("beforeprint", beforePrint);
    window.addEventListener("afterprint", afterPrint);
    return (): void => {
      window.removeEventListener("beforeprint", beforePrint);
      window.removeEventListener("afterprint", afterPrint);
    };
  }, [expandOnPrint, setValue]);

  const setDragValue = React.useCallback((dragged: string | null): void => {
    dragValueRef.current = dragged;
  }, []);

  const handleDrop = React.useCallback(
    (overValue: string): void => {
      const dragged = dragValueRef.current;
      dragValueRef.current = null;
      if (dragged === null || dragged === overValue) {
        return;
      }
      // Read from the document: it is the only record of the order the items are shown in.
      const order = ownItems(rootRef.current).map(itemValue);
      const from = order.indexOf(dragged);
      const to = order.indexOf(overValue);
      if (from === -1 || to === -1) {
        return;
      }
      order.splice(from, 1);
      order.splice(to, 0, dragged);
      onReorder?.(order);
    },
    [onReorder],
  );

  const handleMove = React.useCallback(
    (moved: string, offset: -1 | 1, button: HTMLElement): void => {
      const order = ownItems(rootRef.current).map(itemValue);
      const from = order.indexOf(moved);
      const to = Math.min(Math.max(from + offset, 0), order.length - 1);
      setAnnouncement(labels.moved(to + 1, order.length));
      if (from === -1 || to === from) {
        return;
      }
      order.splice(from, 1);
      order.splice(to, 0, moved);
      movedButtonRef.current = button;
      onReorder?.(order);
    },
    [labels, onReorder],
  );

  // Moving an item moves its DOM nodes, which drops the focus: give it back to the button that was used.
  React.useLayoutEffect(() => {
    movedButtonRef.current?.focus();
    movedButtonRef.current = null;
  });

  const contextValue = React.useMemo(
    (): AccordionContextValue => ({
      variant,
      size,
      separated,
      animate,
      reorderable,
      openValues,
      setDragValue,
      handleDrop,
      handleMove,
      labels,
    }),
    [variant, size, separated, animate, reorderable, openValues, setDragValue, handleDrop, handleMove, labels],
  );

  return (
    <AccordionContext.Provider value={contextValue}>
      <AccordionPrimitive.Root
        ref={rootRef}
        data-slot="accordion"
        role={ariaLabel === undefined ? undefined : "group"}
        aria-label={ariaLabel}
        className={cn(accordionRootClasses(variant, separated), className)}
        multiple={multiple}
        // Base UI fixes controlled or uncontrolled on the first render, so it always gets an array.
        value={openValues}
        onValueChange={handleValueChange}
        {...props}
      />
      {reorderable ? (
        <span role="status" className="sr-only">
          {announcement}
        </span>
      ) : null}
    </AccordionContext.Provider>
  );
});

/** A panel's full content height. Use with `keepMounted` to measure content that loads late. */
export function measureAccordionContent(element: HTMLElement): number {
  return element.scrollHeight;
}

/** base-ui's value shape for the accordion, always an array. */
export type AccordionValue = string[];

function isValueList(value: string | readonly string[]): value is readonly string[] {
  return z.instanceof(Array).safeParse(value).success;
}

/** Turns one value or a list of them into the array `value` and `defaultValue` take. */
export function toAccordionValues(value: string | readonly string[]): AccordionValue {
  return isValueList(value) ? [...value] : [value];
}

export { AccordionContent, AccordionItem, AccordionTrigger } from "@repo/ui/components/accordion-parts";
export type { AccordionItemProps, AccordionTriggerProps } from "@repo/ui/components/accordion-parts";
export {
  accordionItemStatusSchema,
  accordionSizeSchema,
  accordionVariantSchema,
  type AccordionItemStatus,
  type AccordionSize,
  type AccordionVariant,
} from "@repo/ui/components/accordion-context";

export { Accordion };
