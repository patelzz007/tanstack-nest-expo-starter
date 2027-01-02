"use client";

// ============================================
// data-table-cells/shared/cell-overflow.tsx — the "+N" a cell shows for the items it has no room for
// ============================================
// A cell holds a few items (chips, strip tiles) and folds the rest into "+N". The "+N" is a button, so a keyboard
// reaches it like a pointer does: it is named "3 more: Alpha, Beta, Gamma" and opens a tooltip listing them. The
// tooltip's entrance is switched off for reduced motion.

import { Tooltip, TooltipContent, TooltipTrigger } from "@repo/ui/components/tooltip";
import { useUiKitLabels } from "@repo/ui/components/ui-kit-labels-provider";
import { cn } from "cn";
import * as React from "react";

import { DEFAULT_DATA_TABLE_CELL_LABELS } from "./cell-labels";
import { CELL_TEXT_CLASS } from "./cell-style";
import type { DataTableCellDensity } from "./cell-types";

/** The props of {@link CellOverflow}. */
export interface CellOverflowProps {
  /** The words of each item the cell does not show, in order. */
  readonly hidden: readonly string[];
  /** The locale the count is written in. */
  readonly locale: string;
  readonly density: DataTableCellDensity;
}

/** "+N" for the items a cell does not show, with a tooltip listing them; nothing when every item is shown. */
export function CellOverflow({ hidden, locale, density }: CellOverflowProps): React.JSX.Element | null {
  const labels = useUiKitLabels("dataTableCells", DEFAULT_DATA_TABLE_CELL_LABELS);
  if (hidden.length === 0) {
    return null;
  }
  const list = hidden.join(labels.listSeparator);
  return (
    <Tooltip>
      <TooltipTrigger
        type="button"
        data-slot="cell-overflow"
        aria-label={labels.moreItems(hidden.length, list)}
        className={cn(
          "inline-flex shrink-0 items-center rounded-sm bg-muted px-1 font-medium text-muted-foreground tabular-nums outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden",
          CELL_TEXT_CLASS[density],
        )}
      >
        +{hidden.length.toLocaleString(locale)}
      </TooltipTrigger>
      <TooltipContent data-slot="cell-overflow-list" className="motion-reduce:animate-none">
        {list}
      </TooltipContent>
    </Tooltip>
  );
}
