"use client";

// ============================================
// data-table-cells/rating/rating-cell.tsx — a rating as stars or a number
// ============================================

import { formatNumberValue, formatResultText, NumberFormatSpecSchema } from "@repo/ui-kit-logic";
import { Rating } from "@repo/ui/components/rating";
import { cn } from "cn";
import * as React from "react";
import { z } from "zod";

import { useDataTableCellFormat } from "../shared/cell-format-context";
import { CellPlaceholder } from "../shared/cell-placeholder";
import { CELL_TEXT_CLASS } from "../shared/cell-style";
import type { DataTableCellProps } from "../shared/cell-types";

/** How a rating cell shows its value. */
export interface RatingCellConfig {
  /** The highest rating. Default 5. */
  readonly max?: number | undefined;
  /** `stars` (default) draws read-only stars; `numeric` writes "4.5 / 5". */
  readonly variant?: "stars" | "numeric" | undefined;
}

/** One decimal at most: "4.5 / 5". */
const RATING_NUMBER = NumberFormatSpecSchema.parse({ maximumFractionDigits: 1 });

/** The default highest rating. */
const DEFAULT_MAX_RATING = 5;

/**
 * A read-only rating (spec §5.9 "Rating: numeric or star rating"). Stars are one image named by the rating ("Rated 3.5
 * out of 5"); the numeric variant writes the number. A value outside `0…max` is clamped for drawing.
 */
export function RatingCell<TRow>({
  value,
  config,
  density,
  className,
}: DataTableCellProps<TRow, RatingCellConfig>): React.JSX.Element {
  const format = useDataTableCellFormat(density);
  const max = config.max ?? DEFAULT_MAX_RATING;
  if (value === null || value === undefined) {
    return <CellPlaceholder reason="empty" className={cn(CELL_TEXT_CLASS[format.density], className)} />;
  }
  const rating = z.number().safeParse(value);
  if (!rating.success) {
    return <CellPlaceholder reason="invalid" className={cn(CELL_TEXT_CLASS[format.density], className)} />;
  }
  const clamped = Math.min(Math.max(rating.data, 0), max);
  if (config.variant === "numeric") {
    const write = (amount: number): string =>
      formatResultText(formatNumberValue(amount, RATING_NUMBER, format.region.locale), String(amount));
    return (
      <span data-slot="cell-rating" className={cn(CELL_TEXT_CLASS[format.density], "tabular-nums", className)}>
        {`${write(clamped)} / ${write(max)}`}
      </span>
    );
  }
  return (
    <Rating
      rating={clamped}
      maxRating={max}
      size={format.density === "spacious" ? "default" : "sm"}
      className={className}
      data-slot="cell-rating"
    />
  );
}
