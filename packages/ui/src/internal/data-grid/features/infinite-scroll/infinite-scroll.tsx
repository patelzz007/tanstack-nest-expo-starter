// The infinite-scroll feature (spec §5.2 "infinite scrolling" and "lazy loading", §5.11 "infinite loading"). A server
// table reads cursor pages through its `GridQueryPort`; with this feature on, the DataTable appends the page after the
// last one loaded instead of replacing it (the source's `accumulate`, keyed on this feature's id). Nearing the end of
// the rows, or pressing "Load more", asks for the next cursor. A new sort, filter or search starts from the first
// page again. Local rows all show already, so on a local table the feature only warns.

import { DataTableLoadMore } from "@repo/ui/components/data-table/pagination/data-table-load-more";

import { type GridFeature, localisedGridFeature } from "../../grid-feature";
import { GRID_DEFAULT_PAGE_SIZE } from "../../grid-state";
import { DEFAULT_INFINITE_SCROLL_LABELS, type InfiniteScrollLabels } from "./infinite-scroll-labels";

/** How far from the end, in pixels, the next page is asked for when nobody says. */
export const DEFAULT_INFINITE_SCROLL_MARGIN = 200;

/** How the infinite-scroll feature behaves. */
export interface InfiniteScrollOptions {
  /** How far from the end of the rows, in pixels, the next page is asked for; 200 by default. */
  readonly margin?: number;
  readonly labels?: Partial<InfiniteScrollLabels>;
}

/** What the infinite-scroll feature tells the rest of the grid. */
export interface InfiniteScrollConfig {
  readonly margin: number;
  readonly labels: InfiniteScrollLabels;
}

declare module "../../grid-types" {
  interface GridFeatureConfig {
    readonly infiniteScroll?: InfiniteScrollConfig;
  }
}

/** Loads the next cursor page as the reader nears the end, and appends it. */
export function infiniteScroll(options: InfiniteScrollOptions = {}): GridFeature {
  const margin = Math.max(0, options.margin ?? DEFAULT_INFINITE_SCROLL_MARGIN);
  return localisedGridFeature(
    (pack): InfiniteScrollLabels => ({ ...(pack?.infiniteScroll ?? DEFAULT_INFINITE_SCROLL_LABELS), ...options.labels }),
    (labels: InfiniteScrollLabels): GridFeature => ({
      id: "infiniteScroll",
      requires: [],
      tableFeatures: {},
      config: { infiniteScroll: { margin, labels } },
      // Pages are appended by cursor, so the grid starts on the first cursor page and its first load is already one.
      initialState: { pagination: { kind: "cursor", cursor: null, pageSize: GRID_DEFAULT_PAGE_SIZE } },
      slots: {
        footer: (view) => <DataTableLoadMore view={view} labels={labels} margin={margin} />,
      },
    }),
  );
}
