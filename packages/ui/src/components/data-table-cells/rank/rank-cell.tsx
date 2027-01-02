"use client";

// ============================================
// data-table-cells/rank/rank-cell.tsx — a position in a ranking, its medal and how far it moved
// ============================================
// PRESETS.md's `rank` renderer (ours): position, movement, medal for the top three. The position is always shown as a
// number, so a medal's colour is never the only signal; the movement is an arrow and a count of places, and the whole
// cell is read as one sentence ("Rank 2, silver medal, up 2 places"). The movement is the consumer's (a rank change
// since the last period, positive for up), never worked out here.

import {
  formatNumberValue,
  formatResultText,
  NumberFormatSpecSchema,
  trendDirectionOf,
  type CellTone,
  type NumberFormatSpec,
  type TrendDirection,
} from "@repo/ui-kit-logic";
import { useUiKitLabels } from "@repo/ui/components/ui-kit-labels-provider";
import { cn } from "cn";
import { ArrowDown, ArrowUp, Medal, Minus, type LucideIcon } from "lucide-react";
import * as React from "react";
import { z } from "zod";

import { useDataTableCellFormat } from "../shared/cell-format-context";
import { DEFAULT_DATA_TABLE_CELL_LABELS, type RankMedal } from "../shared/cell-labels";
import { readFiniteNumber } from "../shared/cell-number";
import { CellPlaceholder } from "../shared/cell-placeholder";
import { CELL_ICON_CLASS, CELL_TEXT_CLASS, TONE_TEXT_CLASS } from "../shared/cell-style";
import type { DataTableCellProps } from "../shared/cell-types";

export type { RankMedal } from "../shared/cell-labels";

/** The configuration of {@link RankCell}. `{}` shows the position alone. */
export interface RankCellConfig<TRow> {
  /**
   * How many places each row moved since the last period: positive is up (a better rank), negative down, 0 none.
   * `null` (a new entry, or no earlier period) shows no movement.
   */
  readonly movementFor?: ((row: TRow) => number | null | undefined) | undefined;
  /** Whether ranks 1, 2 and 3 wear a gold, silver and bronze medal. Default `false`. */
  readonly medals?: boolean | undefined;
}

/** A rank: a whole number from 1. */
const RankSchema = z.int().min(1);

/** The medal of each of the top three positions. */
const MEDALS: ReadonlyMap<number, RankMedal> = new Map([
  [1, "gold"],
  [2, "silver"],
  [3, "bronze"],
]);

/** Each medal's colour, from the categorical tone tokens (the number beside it is the signal that does not need colour). */
const MEDAL_CLASS: Readonly<Record<RankMedal, string>> = {
  gold: "text-tone-yellow",
  silver: "text-muted-foreground",
  bronze: "text-tone-orange",
};

/** Each direction's arrow. */
const MOVEMENT_ICONS: Readonly<Record<TrendDirection, LucideIcon>> = { up: ArrowUp, down: ArrowDown, flat: Minus };

/** Each direction's tone: a rise is good news. */
const MOVEMENT_TONES: Readonly<Record<TrendDirection, CellTone>> = { up: "success", down: "danger", flat: "muted" };

/** Whole numbers, grouped. */
const RANK_FORMAT: NumberFormatSpec = NumberFormatSpecSchema.parse({ maximumFractionDigits: 0 });

/**
 * A rank cell: the position, a medal for the top three when asked, and the movement since the last period as an arrow
 * and a count of places. A missing value shows the empty placeholder; anything but a whole number from 1 the invalid
 * one.
 */
export function RankCell<TRow>({
  row,
  value,
  config,
  density,
  className,
}: DataTableCellProps<TRow, RankCellConfig<TRow>>): React.JSX.Element {
  const format = useDataTableCellFormat(density);
  const labels = useUiKitLabels("dataTableCells", DEFAULT_DATA_TABLE_CELL_LABELS);
  const textClass = CELL_TEXT_CLASS[format.density];
  const iconClass = CELL_ICON_CLASS[format.density];
  if (value === null || value === undefined) {
    return <CellPlaceholder reason="empty" className={cn(textClass, className)} />;
  }
  const position = RankSchema.safeParse(value);
  if (!position.success) {
    return <CellPlaceholder reason="invalid" className={cn(textClass, className)} />;
  }

  const locale = format.region.locale;
  /** `amount` as a whole number in the viewer's locale. */
  const write = (amount: number): string => formatResultText(formatNumberValue(amount, RANK_FORMAT, locale), String(amount));
  const medal = config.medals === true ? (MEDALS.get(position.data) ?? null) : null;
  const movement = movementOf(readFiniteNumber(config.movementFor?.(row)));
  const name = [
    labels.rank(write(position.data)),
    medal === null ? null : labels.rankMedal(medal),
    movement === null ? null : labels.rankMovement(movement.direction, movement.places),
  ]
    .filter((part): part is string => part !== null)
    .join(labels.listSeparator);

  return (
    <span
      data-slot="cell-rank"
      data-medal={medal ?? "none"}
      className={cn("inline-flex items-center gap-1.5 tabular-nums", textClass, className)}
    >
      {medal === null ? null : (
        <Medal data-slot="cell-rank-medal" className={cn(iconClass, "shrink-0", MEDAL_CLASS[medal])} aria-hidden="true" />
      )}
      <span aria-hidden="true" className="font-medium">
        {write(position.data)}
      </span>
      {movement === null ? null : (
        <span
          data-slot="cell-rank-movement"
          data-direction={movement.direction}
          aria-hidden="true"
          className={cn("inline-flex items-center gap-0.5", TONE_TEXT_CLASS[MOVEMENT_TONES[movement.direction]])}
        >
          <movement.Icon className={cn(iconClass, "shrink-0")} />
          {movement.direction === "flat" ? null : write(movement.places)}
        </span>
      )}
      <span className="sr-only">{name}</span>
    </span>
  );
}

/** A rank's movement: which way, how many places, and its arrow. */
interface RankMovement {
  readonly direction: TrendDirection;
  readonly places: number;
  readonly Icon: LucideIcon;
}

/** The movement of `moved` places, or `null` when the row has none. */
function movementOf(moved: number | null): RankMovement | null {
  if (moved === null) {
    return null;
  }
  const direction = trendDirectionOf(moved);
  return { direction, places: Math.abs(moved), Icon: MOVEMENT_ICONS[direction] };
}
