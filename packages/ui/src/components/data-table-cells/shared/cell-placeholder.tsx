// ============================================
// data-table-cells/shared/cell-placeholder.tsx — what a cell shows with no value, or a value it cannot read
// ============================================

import { useUiKitLabels } from "@repo/ui/components/ui-kit-labels-provider";
import { cn } from "cn";
import * as React from "react";

import { DEFAULT_DATA_TABLE_CELL_LABELS } from "./cell-labels";

/** The props of {@link CellPlaceholder}. */
export interface CellPlaceholderProps {
  /** `empty` for a missing value, `invalid` for one of the wrong shape. */
  readonly reason: "empty" | "invalid";
  readonly className?: string | undefined;
}

/** A muted dash, named for screen readers ("No value" or "Invalid value"), so an empty cell is never silent. */
export function CellPlaceholder({ reason, className }: CellPlaceholderProps): React.JSX.Element {
  const labels = useUiKitLabels("dataTableCells", DEFAULT_DATA_TABLE_CELL_LABELS);
  return (
    <span className={cn("text-muted-foreground", className)} data-slot="cell-placeholder" data-reason={reason}>
      <span aria-hidden="true">—</span>
      <span className="sr-only">{reason === "empty" ? labels.empty : labels.invalid}</span>
    </span>
  );
}
