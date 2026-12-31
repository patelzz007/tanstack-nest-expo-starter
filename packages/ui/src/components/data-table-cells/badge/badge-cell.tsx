"use client";

// ============================================
// data-table-cells/badge/badge-cell.tsx — a label in a badge
// ============================================

import { Badge, type BadgeVariant } from "@repo/ui/components/badge";
import { cn } from "cn";
import * as React from "react";
import { z } from "zod";

import { useDataTableCellFormat } from "../shared/cell-format-context";
import { CellPlaceholder } from "../shared/cell-placeholder";
import { CELL_TEXT_CLASS } from "../shared/cell-style";
import type { DataTableCellProps } from "../shared/cell-types";

/** How a badge cell looks: one variant for the column, or one per row. */
export interface BadgeCellConfig<TRow> {
  /** A badge variant, such as a categorical tone (`blue`, `green`) or `outline`. Default `secondary`. */
  readonly variant?: BadgeVariant | undefined;
  /** The variant of each row; wins over `variant`. */
  readonly variantFor?: ((row: TRow) => BadgeVariant) | undefined;
  /** The words of each row, when they differ from the value. */
  readonly labelFor?: ((row: TRow) => string) | undefined;
}

/** A badge (spec §5.9 "Badge: labels and visual states"). The words are always shown. */
export function BadgeCell<TRow>({
  row,
  value,
  config,
  density,
  className,
}: DataTableCellProps<TRow, BadgeCellConfig<TRow>>): React.JSX.Element {
  const format = useDataTableCellFormat(density);
  if (value === null || value === undefined) {
    return <CellPlaceholder reason="empty" className={cn(CELL_TEXT_CLASS[format.density], className)} />;
  }
  const text = z.union([z.string(), z.number(), z.boolean()]).safeParse(value);
  if (!text.success) {
    return <CellPlaceholder reason="invalid" className={cn(CELL_TEXT_CLASS[format.density], className)} />;
  }
  const variant = config.variantFor === undefined ? (config.variant ?? "secondary") : config.variantFor(row);
  return (
    <Badge variant={variant} size={format.density === "compact" ? "sm" : "default"} className={className} data-slot="cell-badge">
      {config.labelFor === undefined ? String(text.data) : config.labelFor(row)}
    </Badge>
  );
}
