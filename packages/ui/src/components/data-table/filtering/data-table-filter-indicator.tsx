"use client";

// The mark after a filtered column's name in its header (spec §5.3 FIL-015): a small funnel, and for a screen reader
// the word "filtered" in the header's name, so the reader knows which columns narrow the rows without opening a menu.

import type { FilteringLabels } from "@repo/ui/internal/data-grid/features/filtering/filtering-labels";
import { ListFilterIcon } from "lucide-react";
import type * as React from "react";

/** Marks a header whose column is filtered; nothing for one that is not. */
export function DataTableFilterIndicator({
  filtered,
  labels,
}: {
  readonly filtered: boolean;
  readonly labels: FilteringLabels;
}): React.JSX.Element | null {
  if (!filtered) return null;
  return (
    <span data-slot="data-table-filter-indicator" className="inline-flex shrink-0 items-center text-primary">
      <ListFilterIcon aria-hidden className="size-3.5" />
      <span className="sr-only">{`, ${labels.filtered}`}</span>
    </span>
  );
}
