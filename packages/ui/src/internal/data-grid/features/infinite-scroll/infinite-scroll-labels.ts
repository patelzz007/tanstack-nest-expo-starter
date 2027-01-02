// The infinite-scroll feature's copy, in English by default; a grid passes its own through `infiniteScroll({ labels })`.

import { formatRowCount } from "../row-selection/row-selection-labels";

/** The copy of infinite loading. */
export interface InfiniteScrollLabels {
  /** The button that loads the next page, for the keyboard and where scrolling cannot tell. */
  readonly loadMore: string;
  /** Said while the next page loads. */
  readonly loadingMore: string;
  /** Said when the server has no more rows. */
  readonly allLoaded: (count: number) => string;
  /** The announcement after a page was appended. */
  readonly loaded: (added: number) => string;
}

/** The English copy. */
export const DEFAULT_INFINITE_SCROLL_LABELS: InfiniteScrollLabels = {
  loadMore: "Load more",
  loadingMore: "Loading more…",
  allLoaded: (count: number): string => (count === 1 ? "The only row is loaded" : `All ${formatRowCount(count)} rows loaded`),
  loaded: (added: number): string => `${formatRowCount(added)} more ${added === 1 ? "row" : "rows"} loaded`,
};
