// The quick filters' copy, in English by default; a grid passes its own through `quickFilters({ labels })`.

/** The copy of the quick filters and presets. */
export interface QuickFiltersLabels {
  readonly quickFilters: string;
  readonly presets: string;
  /** Why a quick filter cannot be turned on. */
  readonly full: string;
}

/** The English copy. */
export const DEFAULT_QUICK_FILTERS_LABELS: QuickFiltersLabels = {
  quickFilters: "Quick filters",
  presets: "Presets",
  full: "The filter is full. Turn a filter off to add another.",
};

/** The English copy with a grid's own over it. */
export function resolveQuickFiltersLabels(labels: Partial<QuickFiltersLabels> | undefined): QuickFiltersLabels {
  return { ...DEFAULT_QUICK_FILTERS_LABELS, ...labels };
}
