"use client";

// ============================================
// data-table-cells/bar/bar-stacked.tsx — a stacked bar: several parts of a whole, end to end
// ============================================
// PRESETS.md's `bar:stacked` (ours). The parts come from the row through `segments`, so the cell's own value is not
// used. Each part takes a chart colour slot and that slot's fill pattern (`chart-encodings.ts`: solid, diagonal,
// anti-diagonal, crosshatch, dots), so parts are told apart without colour, as the kit's charts do (answer 55: the
// in-cell charts build on the chart marks). The legend is in the name ("Total 100: Email 40, Chat 35, Phone 25") and
// the total is written beside the track.

import type { NumberFormatInput } from "@repo/ui-kit-logic";
import { useUiKitLabels } from "@repo/ui/components/ui-kit-labels-provider";
import {
  CHART_COLOR_SLOTS,
  CHART_SLOT_BACKGROUNDS,
  categoricalChartSlot,
  type ChartColorSlot,
} from "@repo/ui/lib/charts/chart-colors";
import { CHART_SLOT_ENCODINGS, chartPatternStyle } from "@repo/ui/lib/charts/chart-encodings";
import { cn } from "cn";
import * as React from "react";
import { z } from "zod";

import type { DataTableCellFormat } from "../shared/cell-format-context";
import { DEFAULT_DATA_TABLE_CELL_LABELS } from "../shared/cell-labels";
import { readFiniteNumber } from "../shared/cell-number";
import { CellPlaceholder } from "../shared/cell-placeholder";
import { stackedParts } from "./bar-geometry";
import { BarRoot, BarTrack, useBarWriter } from "./bar-parts";

/** One part of a stacked bar. */
export interface BarSegment {
  /** What the part is, for the legend: "Email". */
  readonly label: string;
  /** How much of the whole it is: a finite number, 0 or more. */
  readonly value: number;
  /** Its chart colour slot (`chart-1` … `chart-5`), so a category keeps its colour on every row. Default by position. */
  readonly slot?: ChartColorSlot | undefined;
}

/** A stacked bar. */
export interface BarStackedCellConfig<TRow> {
  readonly variant: "stacked";
  /** The row's parts, in order. More than `MAX_BAR_SEGMENTS` (12), or a part that cannot be read, is invalid. */
  readonly segments: (row: TRow) => readonly BarSegment[];
  /** The value at a full bar, for every row, so rows compare; default each row's own total (a 100% bar). */
  readonly max?: number | undefined;
  /** A per-row maximum; wins over `max` when it answers a finite number. */
  readonly maxFor?: ((row: TRow) => number | null | undefined) | undefined;
  /** Whether the total is shown beside the bar. Default `true`. */
  readonly showValue?: boolean | undefined;
  /** How the parts and the total are written. Default: grouped, up to two decimals. */
  readonly format?: NumberFormatInput | undefined;
}

/** The most parts a stacked bar draws; more could not be told apart in a cell. */
export const MAX_BAR_SEGMENTS = 12;

/** The parts of a stacked bar: named, each a finite amount of 0 or more, and no more than `MAX_BAR_SEGMENTS`. */
const SegmentsSchema = z
  .array(
    z.object({
      label: z.string().min(1),
      value: z.number().min(0),
      slot: z.enum(CHART_COLOR_SLOTS).optional(),
    }),
  )
  .max(MAX_BAR_SEGMENTS);

/** The props of {@link StackedBar}. */
interface StackedBarProps<TRow> {
  readonly row: TRow;
  readonly config: BarStackedCellConfig<TRow>;
  readonly format: DataTableCellFormat;
  readonly className: string | undefined;
}

/** A stacked bar: the parts end to end on the scale, each in its slot's colour and pattern, and the total beside it. */
export function StackedBar<TRow>({ row, config, format, className }: StackedBarProps<TRow>): React.JSX.Element {
  const labels = useUiKitLabels("dataTableCells", DEFAULT_DATA_TABLE_CELL_LABELS);
  const write = useBarWriter(config.format, format.region.locale);
  const parsed = SegmentsSchema.safeParse(config.segments(row));
  if (!parsed.success) {
    return <CellPlaceholder reason="invalid" className={className} />;
  }
  const segments = parsed.data;
  if (segments.length === 0) {
    return <CellPlaceholder reason="empty" className={className} />;
  }
  const fixed = readFiniteNumber(config.maxFor?.(row)) ?? readFiniteNumber(config.max);
  if (fixed !== null && fixed <= 0) {
    return <CellPlaceholder reason="invalid" className={className} />;
  }

  const total = segments.reduce((sum, segment) => sum + segment.value, 0);
  const totalText = write(total);
  const legend = segments.map((segment) => labels.labelledValue(segment.label, write(segment.value))).join(labels.listSeparator);
  const parts = stackedParts(segments, fixed ?? total);

  return (
    <BarRoot variant="stacked" format={format} className={className}>
      <BarTrack name={labels.stacked(totalText, legend)} format={format}>
        {parts.map(({ item: segment, start, size }, index) => {
          const slot = segment.slot ?? categoricalChartSlot(index);
          return size === 0 ? null : (
            <span
              // The parts are the row's, in order: a part's position is its identity.
              key={`${String(index)}-${segment.label}`}
              data-slot="cell-bar-segment"
              data-chart-slot={slot}
              className={cn(
                "absolute inset-y-0 border-e border-background last:border-e-0 forced-colors:border-[Canvas] forced-colors:bg-[CanvasText]",
                CHART_SLOT_BACKGROUNDS[slot],
              )}
              style={{
                ...chartPatternStyle(CHART_SLOT_ENCODINGS[slot].pattern),
                insetInlineStart: `${String(start * 100)}%`,
                width: `${String(size * 100)}%`,
              }}
            />
          );
        })}
      </BarTrack>
      {config.showValue === false ? null : <span aria-hidden="true">{totalText}</span>}
    </BarRoot>
  );
}
