"use client";

// ============================================
// data-table-cells/chips/chips-cell.tsx — a few short labels as chips, the rest folded into "+N"
// ============================================
// PRESETS.md's `chips` renderer (ours): several small badges in one cell, such as hour chips or tags (Job Schedule,
// Technician Capacity, Prospect Database, Resource Planning). The labels come from the row through `chips`, so the
// renderer stays generic; the cell's own value is not used. Every chip is words, so a variant's colour is never the
// only signal. Past `maxVisible`, the rest fold into a "+N" button named and listed in a tooltip.

import { Badge, type BadgeVariant } from "@repo/ui/components/badge";
import { cn } from "cn";
import * as React from "react";
import { z } from "zod";

import { useDataTableCellFormat } from "../shared/cell-format-context";
import { CellOverflow } from "../shared/cell-overflow";
import { CellPlaceholder } from "../shared/cell-placeholder";
import { CELL_TEXT_CLASS } from "../shared/cell-style";
import type { DataTableCellProps } from "../shared/cell-types";

/** One chip: its words, and optionally its own badge variant. */
export interface CellChip {
  readonly label: string;
  /** A badge variant, such as a categorical tone (`blue`) or `outline`; default the column's `variant`. */
  readonly variant?: BadgeVariant | undefined;
}

/** The configuration of {@link ChipsCell}. */
export interface ChipsCellConfig<TRow> {
  /** The row's chips, in order. Chips with no words are skipped; only the first `MAX_CELL_CHIPS` (100) are read. */
  readonly chips: (row: TRow) => readonly CellChip[];
  /** How many chips are shown before the rest fold into "+N": a whole number from 1. Default 3. */
  readonly maxVisible?: number | undefined;
  /** The variant of every chip that names none. Default `secondary`. */
  readonly variant?: BadgeVariant | undefined;
}

/** The most chips a cell reads: more would never be seen, and a long list is cheap to refuse. */
export const MAX_CELL_CHIPS = 100;

/** The chips shown before "+N" when the column says nothing, or something that is not a whole number. */
const DEFAULT_MAX_VISIBLE = 3;

/** A chip limit: a whole number, at least 1. */
const MaxVisibleSchema = z.int().transform((limit): number => Math.max(1, limit));

/**
 * A chips cell: the row's labels as small badges, the first `maxVisible` shown and the rest folded into "+N". A row
 * with no labels shows the empty placeholder.
 */
export function ChipsCell<TRow>({
  row,
  config,
  density,
  className,
}: DataTableCellProps<TRow, ChipsCellConfig<TRow>>): React.JSX.Element {
  const format = useDataTableCellFormat(density);
  const { chips: chipsOf } = config;
  const chips = React.useMemo(
    () =>
      chipsOf(row)
        .slice(0, MAX_CELL_CHIPS)
        .filter((chip) => chip.label !== ""),
    [chipsOf, row],
  );
  if (chips.length === 0) {
    return <CellPlaceholder reason="empty" className={cn(CELL_TEXT_CLASS[format.density], className)} />;
  }
  const limit = MaxVisibleSchema.safeParse(config.maxVisible);
  const shown = limit.success ? limit.data : DEFAULT_MAX_VISIBLE;
  const visible = chips.slice(0, shown);
  const hidden = chips.slice(shown).map((chip) => chip.label);
  return (
    <span data-slot="cell-chips" className={cn("inline-flex max-w-full min-w-0 items-center gap-1", className)}>
      {visible.map((chip, index) => {
        const variant = chip.variant ?? config.variant ?? "secondary";
        return (
          <Badge
            // Labels may repeat, and the list is the row's own: its position is its identity.
            key={`${String(index)}-${chip.label}`}
            variant={variant}
            size={format.density === "compact" ? "sm" : "default"}
            data-slot="cell-chip"
            data-variant={variant}
            title={chip.label}
            className="max-w-32 min-w-0"
          >
            <span className="truncate">{chip.label}</span>
          </Badge>
        );
      })}
      <CellOverflow hidden={hidden} locale={format.region.locale} density={format.density} />
    </span>
  );
}
