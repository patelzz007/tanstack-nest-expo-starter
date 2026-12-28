import { Accordion as AccordionPrimitive } from "@base-ui/react/accordion";
import {
  accordionContentClasses,
  accordionItemClasses,
  AccordionItemContext,
  type AccordionItemStatus,
  accordionPanelClasses,
  accordionTriggerClasses,
  renderHighlightedLabel,
  renderStatusIcon,
  useAccordionContext,
} from "@repo/ui/components/accordion-context";
import { Button } from "@repo/ui/components/button";
import { Kbd } from "@repo/ui/components/kbd";
import { assignRef } from "@repo/ui/lib/core/merge-refs";
import { cn } from "cn";
import { ArrowDownIcon, ArrowUpIcon, ChevronDownIcon, ChevronUpIcon, GripVerticalIcon } from "lucide-react";
import * as React from "react";

const FOCUSABLE_SELECTOR =
  "a[href], button:not([disabled]), input:not([disabled]), textarea:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex='-1'])";

export interface AccordionItemProps extends AccordionPrimitive.Item.Props {
  /** Identifies the item. Required for `value`, `onReorder`, `hashSync`, `persistKey` and the imperative API. */
  readonly value?: string;
  /** Mounts the panel's children only once the item has been open. */
  readonly lazy?: boolean;
  /** Moves focus to the panel's first focusable element when the user opens it. */
  readonly autofocusContent?: boolean;
}

type DragHandlers = Pick<AccordionItemProps, "draggable" | "onDragStart" | "onDragOver" | "onDrop" | "onDragEnd">;

/** One section, identified by its `value`: a trigger and its panel. */
export const AccordionItem = React.forwardRef<HTMLDivElement, AccordionItemProps>(function AccordionItem(
  {
    className,
    children,
    value,
    lazy = false,
    autofocusContent = false,
    onOpenChange,
    onDragStart,
    onDragOver,
    onDrop,
    onDragEnd,
    ...props
  },
  ref,
): React.JSX.Element {
  const { variant, separated, reorderable, openValues, setDragValue, handleDrop } = useAccordionContext();
  const itemDomRef = React.useRef<HTMLDivElement | null>(null);

  // An item can open without a click (default, controlled, restored, imperative), so this follows the open values.
  const isOpen = value !== undefined && openValues.includes(value);
  const [hasOpened, setHasOpened] = React.useState(isOpen);
  if (isOpen && !hasOpened) {
    setHasOpened(true);
  }

  const setRefs = React.useCallback(
    (node: HTMLDivElement | null): void => {
      itemDomRef.current = node;
      assignRef(ref, node);
    },
    [ref],
  );

  const handleOpenChange = React.useCallback(
    (open: boolean, details: AccordionPrimitive.Item.ChangeEventDetails): void => {
      onOpenChange?.(open, details);
      if (!open || details.isCanceled) {
        return;
      }
      // Covers an item without a `value`, which the open values cannot name.
      setHasOpened(true);
      if (autofocusContent) {
        requestAnimationFrame(() => {
          const panel = itemDomRef.current?.querySelector<HTMLElement>("[data-slot='accordion-content']");
          panel?.querySelector<HTMLElement>(FOCUSABLE_SELECTOR)?.focus({ preventScroll: true });
        });
      }
    },
    [autofocusContent, onOpenChange],
  );

  // The events stop here so that reordering a nested accordion does not also drag its parent item.
  const dragHandlers: DragHandlers = reorderable
    ? {
        draggable: true,
        onDragStart: (event): void => {
          onDragStart?.(event);
          event.stopPropagation();
          event.dataTransfer.effectAllowed = "move";
          setDragValue(value ?? null);
        },
        onDragOver: (event): void => {
          onDragOver?.(event);
          event.preventDefault();
          event.stopPropagation();
          event.dataTransfer.dropEffect = "move";
        },
        onDrop: (event): void => {
          onDrop?.(event);
          event.preventDefault();
          event.stopPropagation();
          if (value !== undefined) {
            handleDrop(value);
          }
        },
        onDragEnd: (event): void => {
          onDragEnd?.(event);
          event.stopPropagation();
          setDragValue(null);
        },
      }
    : { onDragStart, onDragOver, onDrop, onDragEnd };

  const itemContextValue = React.useMemo(() => ({ lazy, hasOpened, value }), [lazy, hasOpened, value]);

  return (
    <AccordionPrimitive.Item
      ref={setRefs}
      value={value}
      data-slot="accordion-item"
      data-accordion-value={value}
      onOpenChange={handleOpenChange}
      className={cn(accordionItemClasses(variant, separated), reorderable && "group/accordion-item", className)}
      {...props}
      {...dragHandlers}
    >
      <AccordionItemContext.Provider value={itemContextValue}>{children}</AccordionItemContext.Provider>
    </AccordionPrimitive.Item>
  );
});

export interface AccordionTriggerProps extends AccordionPrimitive.Trigger.Props {
  /** Pins the header to the top of its scroll container. */
  readonly sticky?: boolean;
  /** Replaces the chevrons. */
  readonly icon?: React.ReactNode;
  /** A keyboard shortcut hint. */
  readonly shortcut?: string;
  /** A count badge, such as the number of errors in the section. */
  readonly count?: number | string;
  /** A status icon that replaces the chevrons. */
  readonly status?: AccordionItemStatus;
  /** A search query; its matches inside a string label are highlighted. */
  readonly highlight?: string;
}

/** The chevrons, or what replaces them: a status icon first, then the caller's own icon. */
function renderIndicator(status: AccordionItemStatus, icon: React.ReactNode): React.ReactNode {
  if (status !== "none") {
    return renderStatusIcon(status);
  }
  if (icon !== undefined) {
    return icon;
  }
  return (
    <>
      <ChevronDownIcon
        data-slot="accordion-trigger-icon"
        className="pointer-events-none shrink-0 group-aria-expanded/accordion-trigger:hidden"
      />
      <ChevronUpIcon
        data-slot="accordion-trigger-icon"
        className="pointer-events-none hidden shrink-0 group-aria-expanded/accordion-trigger:inline"
      />
    </>
  );
}

interface AccordionMoveButton {
  readonly offset: -1 | 1;
  readonly label: string;
  readonly Icon: typeof ArrowUpIcon;
}

/**
 * Reordering without a mouse to drag with: by keyboard or touch. Beside the trigger, as a button cannot hold another.
 * Always shown to a finger; to a pointer that can hover, once the item is hovered or a button focused.
 */
function AccordionMoveButtons({ value, triggerId }: { readonly value: string; readonly triggerId?: string }): React.JSX.Element {
  const { handleMove, labels } = useAccordionContext();
  const buttons: readonly AccordionMoveButton[] = [
    { offset: -1, label: labels.moveUp, Icon: ArrowUpIcon },
    { offset: 1, label: labels.moveDown, Icon: ArrowDownIcon },
  ];

  return (
    <span data-slot="accordion-move-buttons" className="flex shrink-0 items-center gap-1 ps-1">
      {buttons.map(({ offset, label, Icon }) => (
        <Button
          key={offset}
          type="button"
          variant="ghost"
          size="icon-sm"
          aria-label={label}
          aria-describedby={triggerId}
          className="focus-visible:opacity-100 pointer-fine:opacity-0 pointer-fine:group-hover/accordion-item:opacity-100"
          onClick={(event): void => handleMove(value, offset, event.currentTarget)}
        >
          <Icon aria-hidden="true" className="size-4" />
        </Button>
      ))}
    </span>
  );
}

/** The button that opens and closes its item's panel. */
export const AccordionTrigger = React.forwardRef<HTMLButtonElement, AccordionTriggerProps>(function AccordionTrigger(
  { className, children, sticky = false, icon, shortcut, count, status = "none", highlight, ...props },
  ref,
): React.JSX.Element {
  const { variant, size, reorderable } = useAccordionContext();
  const { value } = React.useContext(AccordionItemContext);
  const generatedId = React.useId();
  const movable = reorderable && value !== undefined;
  const triggerId = props.id ?? (movable ? generatedId : undefined);
  const indicator = renderIndicator(status, icon);
  // The chevrons alone sit directly in the button; anything more shares one trailing group.
  const hasSlots = shortcut !== undefined || count !== undefined || icon !== undefined || status !== "none" || reorderable;

  return (
    <AccordionPrimitive.Header className={cn("flex", sticky && "sticky top-0 z-sticky bg-background/95 backdrop-blur-sm")}>
      <AccordionPrimitive.Trigger
        ref={ref}
        data-slot="accordion-trigger"
        className={cn(accordionTriggerClasses(variant, size), className)}
        {...props}
        id={triggerId}
      >
        {renderHighlightedLabel(children, highlight)}
        {hasSlots ? (
          <span data-slot="accordion-trigger-slots" className="ml-auto flex shrink-0 items-center gap-2 pl-2">
            {shortcut === undefined ? null : <Kbd>{shortcut}</Kbd>}
            {count === undefined ? null : (
              <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-muted px-1.5 text-xs font-medium text-muted-foreground tabular-nums">
                {count}
              </span>
            )}
            {reorderable ? (
              <GripVerticalIcon className="pointer-events-none size-4 shrink-0 text-muted-foreground opacity-0 transition-opacity group-hover/accordion-trigger:opacity-60" />
            ) : null}
            {indicator}
          </span>
        ) : (
          indicator
        )}
      </AccordionPrimitive.Trigger>
      {movable ? <AccordionMoveButtons value={value} triggerId={triggerId} /> : null}
    </AccordionPrimitive.Header>
  );
});

/** The open and closing body. `className` goes to the inner wrapper, which holds the padding and typography. */
export const AccordionContent = React.forwardRef<HTMLDivElement, AccordionPrimitive.Panel.Props>(function AccordionContent(
  { className, children, ...props },
  ref,
): React.JSX.Element {
  const { variant, size, animate } = useAccordionContext();
  const { lazy, hasOpened } = React.useContext(AccordionItemContext);

  return (
    <AccordionPrimitive.Panel
      ref={ref}
      data-slot="accordion-content"
      className={accordionPanelClasses(variant, animate)}
      {...props}
    >
      <div className={cn(accordionContentClasses(variant, size), className)}>{lazy && !hasOpened ? null : children}</div>
    </AccordionPrimitive.Panel>
  );
});
