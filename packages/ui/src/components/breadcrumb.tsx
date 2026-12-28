"use client";

import { mergeProps } from "@base-ui/react/merge-props";
import { useRender } from "@base-ui/react/use-render";
import { useUiKitLabels } from "@repo/ui/components/ui-kit-labels-provider";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "cn";
import { ChevronRightIcon, MoreHorizontalIcon } from "lucide-react";
import * as React from "react";

const DEFAULT_LABELS: { readonly ariaLabel: string; readonly ellipsis: string } = { ariaLabel: "breadcrumb", ellipsis: "More" };

/** CVA variants for the list — density (size) and wrap/scroll behaviour. */
const breadcrumbListVariants = cva("flex items-center gap-1.5 text-muted-foreground sm:gap-2.5", {
  variants: {
    /** Text size: `default` or `sm`. */
    size: {
      default: "text-sm",
      sm: "gap-1 text-xs sm:gap-1.5",
    },
    /** Keeps the trail on one line and scrolls it sideways instead of wrapping. */
    scrollable: {
      false: "flex-wrap break-words",
      true: "[scrollbar-width:none] flex-nowrap overflow-x-auto pb-1 [&::-webkit-scrollbar]:hidden",
    },
  },
  defaultVariants: {
    size: "default",
    scrollable: false,
  },
});

type BreadcrumbListVariants = VariantProps<typeof breadcrumbListVariants>;

export interface BreadcrumbProps extends React.ComponentProps<"nav"> {
  /** The accessible name of the navigation region, "breadcrumb" by default. A standard `aria-label` wins. */
  readonly ariaLabel?: string | undefined;
}

/** The path from the top of the app to the current page: a `nav` named "breadcrumb". */
const Breadcrumb = React.forwardRef<HTMLElement, BreadcrumbProps>(function Breadcrumb(
  { className, ariaLabel, ...props },
  ref,
): React.JSX.Element {
  const labels = useUiKitLabels("breadcrumb", DEFAULT_LABELS);
  return <nav ref={ref} aria-label={ariaLabel ?? labels.ariaLabel} data-slot="breadcrumb" className={cn(className)} {...props} />;
});

export interface BreadcrumbListProps extends React.ComponentProps<"ol">, BreadcrumbListVariants {
  /** Typed as `ReactNode` so any separator node can be injected (feature — custom separators). */
  readonly children?: React.ReactNode;
}

/** The ordered list of levels. */
const BreadcrumbList = React.memo(
  React.forwardRef<HTMLOListElement, BreadcrumbListProps>(function BreadcrumbList(
    { className, size = "default", scrollable = false, ...props },
    ref,
  ): React.JSX.Element {
    return (
      <ol
        ref={ref}
        data-slot="breadcrumb-list"
        className={cn(breadcrumbListVariants({ size, scrollable }), className)}
        {...props}
      />
    );
  }),
);

/** One level of the trail. */
const BreadcrumbItem = React.memo(
  React.forwardRef<HTMLLIElement, React.ComponentProps<"li">>(function BreadcrumbItem(
    { className, ...props },
    ref,
  ): React.JSX.Element {
    return <li ref={ref} data-slot="breadcrumb-item" className={cn("inline-flex items-center gap-1.5", className)} {...props} />;
  }),
);

/** A link back to a level. Pass your router's link through `render`. */
const BreadcrumbLink = React.memo(
  React.forwardRef<HTMLAnchorElement, useRender.ComponentProps<"a">>(function BreadcrumbLink(
    { className, render, ...props },
    ref,
  ): React.JSX.Element {
    return useRender({
      ref,
      defaultTagName: "a",
      props: mergeProps<"a">(
        {
          className: cn("transition-colors hover:text-foreground", className),
        },
        props,
      ),
      render,
      state: {
        slot: "breadcrumb-link",
      },
    });
  }),
);

/** The current page: text, not a link, with `aria-current="page"`. */
const BreadcrumbPage = React.memo(
  React.forwardRef<HTMLSpanElement, React.ComponentProps<"span">>(function BreadcrumbPage(
    { className, ...props },
    ref,
  ): React.JSX.Element {
    // Native `aria-current="page"` on a plain span — the current page is
    // announced but NOT focusable (no `tabIndex`, no `role="link"`): it is
    // not a link and must never be reached by the keyboard.
    return (
      <span
        ref={ref}
        data-slot="breadcrumb-page"
        aria-current="page"
        className={cn("font-normal text-foreground", className)}
        {...props}
      />
    );
  }),
);

/** The divider between levels, hidden from assistive technology; a chevron unless given children. */
const BreadcrumbSeparator = React.memo(
  React.forwardRef<HTMLLIElement, React.ComponentProps<"li">>(function BreadcrumbSeparator(
    { children, className, ...props },
    ref,
  ): React.JSX.Element {
    return (
      <li
        ref={ref}
        data-slot="breadcrumb-separator"
        role="presentation"
        aria-hidden="true"
        className={cn("[&>svg]:size-3.5", className)}
        {...props}
      >
        {children ?? <ChevronRightIcon className="rtl:rotate-180" />}
      </li>
    );
  }),
);

export interface BreadcrumbEllipsisProps extends React.ComponentProps<"span"> {
  /** The screen-reader label of the ellipsis, "More" by default. */
  readonly label?: string | undefined;
}

/** Stands in for collapsed levels in the middle of a long trail, often as a dropdown trigger. */
const BreadcrumbEllipsis = React.memo(
  React.forwardRef<HTMLSpanElement, BreadcrumbEllipsisProps>(function BreadcrumbEllipsis(
    { className, label, ...props },
    ref,
  ): React.JSX.Element {
    const labels = useUiKitLabels("breadcrumb", DEFAULT_LABELS);
    return (
      <span
        ref={ref}
        data-slot="breadcrumb-ellipsis"
        role="presentation"
        aria-hidden="true"
        className={cn("flex size-5 items-center justify-center [&>svg]:size-4", className)}
        {...props}
      >
        <MoreHorizontalIcon />
        <span className="sr-only">{label ?? labels.ellipsis}</span>
      </span>
    );
  }),
);

export { Breadcrumb, BreadcrumbEllipsis, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator };
