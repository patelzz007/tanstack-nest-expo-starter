// The copy of the pagination landmark (`components/pagination.tsx`), in English by default. An app passes its own
// through the labels provider's `pagination` family.

/** The copy of a pagination landmark. */
export interface PaginationLabels {
  /** Accessible name of the pagination `<nav>` landmark. */
  readonly ariaLabel: string;
  /** The visible text of the previous and next links. */
  readonly previous: string;
  readonly next: string;
  /** Their accessible names. */
  readonly previousAria: string;
  readonly nextAria: string;
  /** Screen-reader text of the skipped-pages ellipsis. */
  readonly morePages: string;
}

/** The English copy. */
export const DEFAULT_PAGINATION_LABELS: PaginationLabels = {
  ariaLabel: "pagination",
  previous: "Previous",
  next: "Next",
  previousAria: "Go to previous page",
  nextAria: "Go to next page",
  morePages: "More pages",
};
