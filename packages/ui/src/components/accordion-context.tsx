import { cn } from "cn";
import { AlertCircleIcon, CheckIcon, Loader2Icon } from "lucide-react";
import * as React from "react";
import { z } from "zod";

/** The visual treatment of the whole accordion. `default` is this design system's divided list. */
export const accordionVariantSchema = z.enum(["default", "bordered", "ghost", "flush"]);

/** How dense the accordion is. */
export const accordionSizeSchema = z.enum(["sm", "default", "lg"]);

/** Trailing indicator that replaces the chevrons. */
export const accordionItemStatusSchema = z.enum(["none", "loading", "done", "error"]);

/** Used to detect string-only trigger labels for `highlight`. */
const accordionLabelSchema = z.string();

export type AccordionVariant = z.infer<typeof accordionVariantSchema>;
export type AccordionSize = z.infer<typeof accordionSizeSchema>;
export type AccordionItemStatus = z.infer<typeof accordionItemStatusSchema>;

/** The copy of a reorderable accordion. */
export interface AccordionLabels {
  /** Accessible names of the buttons beside each header; the header's own text describes which section. */
  readonly moveUp: string;
  readonly moveDown: string;
  /** Announced after a button moves a section. */
  readonly moved: (position: number, total: number) => string;
}

export const DEFAULT_ACCORDION_LABELS: AccordionLabels = {
  moveUp: "Move section up",
  moveDown: "Move section down",
  moved: (position: number, total: number): string => `Section is now ${String(position)} of ${String(total)}.`,
};

export interface AccordionContextValue {
  readonly variant: AccordionVariant;
  readonly size: AccordionSize;
  readonly separated: boolean;
  readonly animate: boolean;
  readonly reorderable: boolean;
  /** The values currently open. */
  readonly openValues: readonly string[];
  /** Records the item being dragged, or `null` when a drag ends. */
  readonly setDragValue: (value: string | null) => void;
  /** Moves the dragged item to the place of the item it was dropped on. */
  readonly handleDrop: (overValue: string) => void;
  /** Moves an item one place from a button, which keeps the focus. */
  readonly handleMove: (value: string, offset: -1 | 1, button: HTMLElement) => void;
  readonly labels: AccordionLabels;
}

export const AccordionContext = React.createContext<AccordionContextValue | null>(null);

export function useAccordionContext(): AccordionContextValue {
  const context = React.useContext(AccordionContext);
  if (context === null) {
    throw new Error("Accordion parts must be rendered inside <Accordion>.");
  }
  return context;
}

/** What `AccordionContent` needs to know about its item to mount lazily. */
export interface AccordionItemContextValue {
  readonly lazy: boolean;
  readonly hasOpened: boolean;
  readonly value?: string | undefined;
}

export const AccordionItemContext = React.createContext<AccordionItemContextValue>({ lazy: false, hasOpened: true });

export function accordionRootClasses(variant: AccordionVariant, separated: boolean): string {
  return cn("flex w-full flex-col", variant === "bordered" && "gap-2", !separated && "gap-0");
}

export function accordionItemClasses(variant: AccordionVariant, separated: boolean): string {
  if (variant === "default") {
    return separated ? "not-last:border-b" : "";
  }
  return cn(
    "group/accordion-item overflow-hidden transition-colors hover:bg-muted/40",
    // Each bordered item is its own tile; the open one takes a primary border and a soft shadow.
    variant === "bordered" &&
      "rounded-lg border border-border bg-card has-[[aria-expanded='true']]:border-primary/40 has-[[aria-expanded='true']]:shadow-sm",
    variant === "ghost" && "rounded-md",
    "data-disabled:pointer-events-none data-disabled:opacity-50",
  );
}

/** Places the chevrons and any other trigger icon at the end of the row. */
const TRIGGER_ICON_CLASSES =
  "**:data-[slot=accordion-trigger-icon]:ml-auto **:data-[slot=accordion-trigger-icon]:size-4 **:data-[slot=accordion-trigger-icon]:text-muted-foreground";

const DEFAULT_TRIGGER_CLASSES = cn(
  "group/accordion-trigger relative flex flex-1 items-start justify-between rounded-lg border border-transparent py-2.5 text-left text-sm font-medium transition-all outline-none hover:underline focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:after:border-ring aria-disabled:pointer-events-none aria-disabled:opacity-50",
  TRIGGER_ICON_CLASSES,
);

const VARIANT_TRIGGER_CLASSES = cn(
  "group/accordion-trigger relative flex w-full flex-1 items-start justify-between gap-3 rounded-md border border-transparent text-start font-medium transition-colors outline-none aria-expanded:bg-muted/40",
  "focus-visible:border-primary/50 focus-visible:ring-2 focus-visible:ring-primary/25",
  // Accent bar on the open item.
  "before:absolute before:start-0 before:top-1/2 before:h-4 before:w-0.5 before:-translate-y-1/2 before:rounded-full before:bg-primary before:opacity-0 before:transition-opacity before:content-[''] aria-expanded:before:opacity-100",
  TRIGGER_ICON_CLASSES,
);

function variantPaddingClasses(variant: AccordionVariant): string {
  return cn(variant === "bordered" && "px-3", variant !== "bordered" && "px-2");
}

export function accordionTriggerClasses(variant: AccordionVariant, size: AccordionSize): string {
  if (variant === "default") {
    return cn(DEFAULT_TRIGGER_CLASSES, size === "sm" && "min-h-11 py-2 text-xs", size === "lg" && "py-3.5 text-base");
  }
  return cn(
    VARIANT_TRIGGER_CLASSES,
    size === "sm" && "min-h-11 py-2.5 text-xs",
    size === "default" && "py-4 text-sm",
    size === "lg" && "py-5 text-base",
    variantPaddingClasses(variant),
  );
}

export function accordionPanelClasses(variant: AccordionVariant, animate: boolean): string {
  return cn(
    "overflow-hidden text-sm",
    variant !== "default" && "data-open:border-t data-open:border-border",
    animate && "data-open:animate-accordion-down data-closed:animate-accordion-up",
  );
}

export function accordionContentClasses(variant: AccordionVariant, size: AccordionSize): string {
  const base =
    "h-(--accordion-panel-height) pt-0 pb-2.5 data-ending-style:h-0 data-starting-style:h-0 [&_a]:underline [&_a]:underline-offset-3 [&_a]:hover:text-foreground [&_p:not(:last-child)]:mb-4";
  if (variant === "default") {
    return cn(base, size === "sm" && "pb-2 text-xs", size === "lg" && "pb-4 text-base");
  }
  return cn(
    base,
    size === "sm" && "pb-3 text-xs",
    size === "default" && "pb-4",
    size === "lg" && "pb-5 text-base",
    variantPaddingClasses(variant),
  );
}

export function renderStatusIcon(status: Exclude<AccordionItemStatus, "none">): React.ReactNode {
  if (status === "loading") {
    return (
      <Loader2Icon
        data-slot="accordion-status-icon"
        className="pointer-events-none size-4 shrink-0 animate-spin text-muted-foreground"
      />
    );
  }
  if (status === "done") {
    return <CheckIcon data-slot="accordion-status-icon" className="pointer-events-none size-4 shrink-0 text-primary" />;
  }
  return <AlertCircleIcon data-slot="accordion-status-icon" className="pointer-events-none size-4 shrink-0 text-destructive" />;
}

/**
 * Wraps the case-insensitive matches of `highlight` in `<mark>`. Only a string label can be highlighted; anything richer,
 * and a label without a match, is returned untouched.
 */
export function renderHighlightedLabel(children: React.ReactNode, highlight: string | undefined): React.ReactNode {
  const query = highlight?.trim().toLowerCase();
  const parsed = accordionLabelSchema.safeParse(children);
  if (query === undefined || query === "" || !parsed.success) {
    return children;
  }
  const source = parsed.data;
  const lowerSource = source.toLowerCase();
  const segments: React.ReactNode[] = [];
  let cursor = 0;
  let at = lowerSource.indexOf(query);
  while (at !== -1) {
    const end = at + query.length;
    segments.push(
      source.slice(cursor, at),
      <mark key={at} className="rounded-sm bg-accent px-0.5 text-accent-foreground">
        {source.slice(at, end)}
      </mark>,
    );
    cursor = end;
    at = lowerSource.indexOf(query, cursor);
  }
  if (cursor === 0) {
    return children;
  }
  // One element, so the trigger's flex layout does not spread the pieces apart.
  return (
    <span data-slot="accordion-trigger-label">
      {segments}
      {source.slice(cursor)}
    </span>
  );
}
