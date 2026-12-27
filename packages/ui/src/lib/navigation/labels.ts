/** Copy interfaces of the navigation components (`breadcrumbTrail` and `carousel`), with their English defaults. */

/** Copy for `BreadcrumbTrail`'s status states, collapse popover and copy-link action. */
export interface BreadcrumbTrailLabels {
  /** Error-state message (the trail's `errorMessage` prop still wins). */
  readonly errorMessage: string;
  readonly retry: string;
  readonly copyLink: string;
  /** Tooltip after a failed copy. */
  readonly copyLinkFailedTitle: string;
  /** Polite live-region announcements after a copy attempt. */
  readonly linkCopied: string;
  readonly copyFailed: string;
  readonly moreBreadcrumbsAriaLabel: string;
  readonly showAllBreadcrumbsTitle: string;
}

export const DEFAULT_BREADCRUMB_TRAIL_LABELS: BreadcrumbTrailLabels = {
  errorMessage: "Could not load the breadcrumb trail",
  retry: "Retry",
  copyLink: "Copy link to this page",
  copyLinkFailedTitle: "Could not copy — select the address bar manually",
  linkCopied: "Link copied",
  copyFailed: "Could not copy link",
  moreBreadcrumbsAriaLabel: "More breadcrumbs",
  showAllBreadcrumbsTitle: "Show all breadcrumbs",
};

/** Copy for `Carousel`: the region/slide role descriptions and the arrow buttons. */
export interface CarouselLabels {
  readonly carouselRoleDescription: string;
  readonly slideRoleDescription: string;
  readonly previousSlide: string;
  readonly nextSlide: string;
  /** A slide's position for assistive technology, e.g. "Image 2 of 5". */
  readonly slidePosition: (position: number, total: number) => string;
  /** The dot that jumps to a slide, e.g. "Show image 2". */
  readonly goToSlide: (position: number) => string;
}

export const DEFAULT_CAROUSEL_LABELS: CarouselLabels = {
  carouselRoleDescription: "carousel",
  slideRoleDescription: "slide",
  previousSlide: "Previous slide",
  nextSlide: "Next slide",
  slidePosition: (position, total) => `Image ${String(position)} of ${String(total)}`,
  goToSlide: (position) => `Show image ${String(position)}`,
};
