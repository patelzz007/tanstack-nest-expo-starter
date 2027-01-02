"use client";

import { Button, buttonVariants } from "@repo/ui/components/button";
import { useUiKitLabels } from "@repo/ui/components/ui-kit-labels-provider";
import { DEFAULT_PAGINATION_LABELS, type PaginationLabels } from "@repo/ui/lib/labels/pagination-labels";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "cn";
import { ChevronLeftIcon, ChevronRightIcon, MoreHorizontalIcon } from "lucide-react";
import * as React from "react";

const paginationVariants = cva("mx-auto flex w-full justify-center", {
  variants: {
    /** The pager's look; one treatment today. */
    variant: {
      default: "",
    },
    /** Text size: `default` or `sm`. */
    size: {
      default: "",
      sm: "text-sm",
    },
    /** `loading` or `disabled` dims the pager and stops clicks while a page loads. */
    state: {
      default: "",
      loading: "pointer-events-none opacity-60",
      disabled: "pointer-events-none opacity-50",
      error: "",
    },
  },
  defaultVariants: {
    variant: "default",
    size: "default",
    state: "default",
  },
});

type PaginationProps = React.ComponentProps<"nav"> & VariantProps<typeof paginationVariants>;

/** The `<nav>` landmark, named "pagination" unless an `aria-label` says otherwise. */
const Pagination = React.forwardRef<HTMLElement, PaginationProps>(function Pagination(
  { className, variant, size, state, "aria-label": ariaLabel, ...props },
  ref,
): React.JSX.Element {
  const navLabels = useUiKitLabels("pagination", DEFAULT_PAGINATION_LABELS);
  return (
    <nav
      ref={ref}
      aria-label={ariaLabel ?? navLabels.ariaLabel}
      data-slot="pagination"
      className={cn(paginationVariants({ variant, size, state }), className)}
      {...props}
    />
  );
});

/** The list of page items. */
const PaginationContent = React.forwardRef<HTMLUListElement, React.ComponentProps<"ul">>(function PaginationContent(
  { className, ...props },
  ref,
): React.JSX.Element {
  return <ul ref={ref} data-slot="pagination-content" className={cn("flex items-center gap-1", className)} {...props} />;
});

/** Holds one link, the previous or next control, or the ellipsis. */
const PaginationItem = React.forwardRef<HTMLLIElement, React.ComponentProps<"li">>(function PaginationItem(
  { ...props },
  ref,
): React.JSX.Element {
  return <li ref={ref} data-slot="pagination-item" {...props} />;
});

type PaginationLinkProps = {
  /** Marks the current page: styled, with `aria-current="page"`. */
  isActive?: boolean;
} & Pick<React.ComponentProps<typeof Button>, "size"> &
  React.ComponentProps<"a">;

/** A real link to a page, styled as a button. `isActive` marks the current page. */
const PaginationLink = React.forwardRef<HTMLAnchorElement, PaginationLinkProps>(function PaginationLink(
  { className, isActive, size = "icon", children, ...props },
  ref,
): React.JSX.Element {
  // A real link styled as a button — `Button` rendering an `<a>` would add
  // `role="button"`, and screen readers would announce navigation as a button.
  return (
    <a
      ref={ref}
      aria-current={isActive ? "page" : undefined}
      data-slot="pagination-link"
      data-active={isActive}
      className={cn(buttonVariants({ variant: isActive ? "outline" : "ghost", size }), className)}
      {...props}
    >
      {children}
    </a>
  );
});

type PaginationNavLabels = Pick<PaginationLabels, "previous" | "next" | "previousAria" | "nextAria">;

type PaginationPreviousProps = React.ComponentProps<typeof PaginationLink> & {
  /** The visible label; "Previous", or the language provider's word for it, by default. */
  readonly text?: string | undefined;
  /** The accessible name, for localisation. */
  readonly labels?: Pick<PaginationNavLabels, "previousAria"> | undefined;
};

/** A link to the previous page. */
const PaginationPrevious = React.forwardRef<HTMLAnchorElement, PaginationPreviousProps>(function PaginationPrevious(
  { className, text, labels, ...props },
  ref,
): React.JSX.Element {
  const provided = useUiKitLabels("pagination", DEFAULT_PAGINATION_LABELS);
  return (
    <PaginationLink
      ref={ref}
      aria-label={labels?.previousAria ?? provided.previousAria}
      size="default"
      className={cn("ps-2!", className)}
      {...props}
    >
      <ChevronLeftIcon data-icon="inline-start" className="rtl:rotate-180" />
      <span className="hidden sm:block">{text ?? provided.previous}</span>
    </PaginationLink>
  );
});

type PaginationNextProps = React.ComponentProps<typeof PaginationLink> & {
  /** The visible label; "Next", or the language provider's word for it, by default. */
  readonly text?: string | undefined;
  /** The accessible name, for localisation. */
  readonly labels?: Pick<PaginationNavLabels, "nextAria"> | undefined;
};

/** A link to the next page. */
const PaginationNext = React.forwardRef<HTMLAnchorElement, PaginationNextProps>(function PaginationNext(
  { className, text, labels, ...props },
  ref,
): React.JSX.Element {
  const provided = useUiKitLabels("pagination", DEFAULT_PAGINATION_LABELS);
  return (
    <PaginationLink
      ref={ref}
      aria-label={labels?.nextAria ?? provided.nextAria}
      size="default"
      className={cn("pe-2!", className)}
      {...props}
    >
      <span className="hidden sm:block">{text ?? provided.next}</span>
      <ChevronRightIcon data-icon="inline-end" className="rtl:rotate-180" />
    </PaginationLink>
  );
});

type PaginationEllipsisProps = React.ComponentProps<"span"> & {
  /** The ellipsis's text alternative; "More pages", or the language provider's words for it, by default. */
  readonly morePagesLabel?: string | undefined;
};

/** Marks skipped pages, hidden from assistive technology with a text alternative. */
const PaginationEllipsis = React.forwardRef<HTMLSpanElement, PaginationEllipsisProps>(function PaginationEllipsis(
  { className, morePagesLabel, ...props },
  ref,
): React.JSX.Element {
  const provided = useUiKitLabels("pagination", DEFAULT_PAGINATION_LABELS);
  return (
    <span
      ref={ref}
      aria-hidden
      data-slot="pagination-ellipsis"
      className={cn("flex size-9 items-center justify-center [&_svg:not([class*='size-'])]:size-4", className)}
      {...props}
    >
      <MoreHorizontalIcon />
      <span className="sr-only">{morePagesLabel ?? provided.morePages}</span>
    </span>
  );
});

export {
  Pagination,
  PaginationContent,
  PaginationEllipsis,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
  paginationVariants,
  type PaginationNavLabels,
};
