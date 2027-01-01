// The search feature (spec §5.4 and §5.12, Phase 2.1). One field in the toolbar searches every column that holds text
// or numbers. Typing is debounced into the `globalFilter` slice, so the rows change once the person pauses. On local
// rows TanStack's global filtering does the matching: its automatic filter function is `filterFn_includesString`
// (case-insensitive "contains"), so no filter-function registry is needed and none is overwritten. On a server table the
// query already carries the slice as its `search`, and the server matches. Its row model is the filtering feature's
// (`createGridFilteredRowModel`), so whichever of the two is listed last, the filter builder's tree still applies.

import { DataTableSearch } from "@repo/ui/components/data-table/toolbar/data-table-search";
import { globalFilteringFeature } from "@tanstack/react-table";

import { type GridFeature, localisedGridFeature } from "../../grid-feature";
import { createGridFilteredRowModel } from "../filter-builder/filter-tree-rows";
import { DEFAULT_GLOBAL_SEARCH_LABELS, type GlobalSearchLabels } from "./global-search-labels";

/** How the search feature behaves. */
export interface GlobalSearchOptions {
  /** How long (ms) typing must pause before the rows are searched; 300 by default, 0 to search on every key. */
  readonly debounceMs?: number;
  readonly labels?: Partial<GlobalSearchLabels>;
}

/** What the search feature tells the rest of the grid. */
export interface GlobalSearchConfig {
  readonly debounceMs: number;
  readonly labels: GlobalSearchLabels;
}

declare module "../../grid-types" {
  interface GridFeatureConfig {
    readonly globalSearch?: GlobalSearchConfig;
  }
}

/** The pause before a search runs when the grid does not say. */
export const DEFAULT_SEARCH_DEBOUNCE_MS = 300;

/** A search field over every column, debounced, with the count of matching rows announced. */
export function globalSearch(options: GlobalSearchOptions = {}): GridFeature {
  const debounceMs = Math.max(0, options.debounceMs ?? DEFAULT_SEARCH_DEBOUNCE_MS);
  return localisedGridFeature(
    (pack): GlobalSearchLabels => ({ ...(pack?.globalSearch ?? DEFAULT_GLOBAL_SEARCH_LABELS), ...options.labels }),
    (labels: GlobalSearchLabels): GridFeature => ({
      id: "globalSearch",
      requires: [],
      tableFeatures: { globalFilteringFeature, filteredRowModel: createGridFilteredRowModel() },
      config: { globalSearch: { debounceMs, labels } },
      slots: {
        toolbarStart: (view) => <DataTableSearch view={view} debounceMs={debounceMs} labels={labels} />,
      },
    }),
  );
}
