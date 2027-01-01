"use client";

// ============================================
// data-table-cells/bar/bar-parts.tsx — what every in-cell bar shares: its scale, its writer, its root and its track
// ============================================
// The bar renderer has five variants (value, diverging, bullet, split, stacked), each in its own file with its own
// config. They share the scale options, the way numbers are written, the root that carries the variant, and the track:
// one `img` sized to the density, named with the whole reading.

import type { CellTone, NumberFormatInput } from "@repo/ui-kit-logic";
import { formatNumberValue, formatResultText, NumberFormatSpecSchema } from "@repo/ui-kit-logic";
import { cn } from "cn";
import * as React from "react";

import type { DataTableCellFormat } from "../shared/cell-format-context";
import { readFiniteNumber } from "../shared/cell-number";
import { CELL_CHART_HEIGHT_PX, CELL_CHART_WIDTH_PX, CELL_TEXT_CLASS } from "../shared/cell-style";
import { barThickness } from "./bar-geometry";

/** The scale every bar but a stacked one is drawn against, and how its numbers look. */
export interface BarScaleConfig<TRow> {
  /** The value at a full bar, for every row; must be above the minimum, else the cell shows the invalid placeholder. */
  readonly max: number;
  /** A per-row maximum; wins over `max` when it answers a finite number, else `max` is used. */
  readonly maxFor?: ((row: TRow) => number | null | undefined) | undefined;
  /** The value at the track's start. Default 0 (and `-max` for a `diverging` bar). */
  readonly min?: number | undefined;
  /** Whether the formatted value is shown beside the bar. Default `true`. */
  readonly showValue?: boolean | undefined;
  /** How the values, the maximum and the target are written. Default: grouped, up to two decimals. */
  readonly format?: NumberFormatInput | undefined;
  /** The bar's semantic tone, for every row. Default `info`. */
  readonly tone?: CellTone | undefined;
  /** A per-row tone; wins over `tone` when given, and `null` falls back to `info`. */
  readonly toneFor?: ((row: TRow) => CellTone | null | undefined) | undefined;
}

/** The default tone of a bar. */
export const DEFAULT_BAR_TONE: CellTone = "info";

/** The row's maximum: its own when `maxFor` answers a finite number, else the column's. */
export function barMaxOf<TRow>(row: TRow, config: Pick<BarScaleConfig<TRow>, "max" | "maxFor">): number {
  return readFiniteNumber(config.maxFor?.(row)) ?? config.max;
}

/** The row's tone: the per-row tone when the column gives one, else the column's, else `info`. */
export function barToneOf<TRow>(row: TRow, config: Pick<BarScaleConfig<TRow>, "tone" | "toneFor">): CellTone {
  return (config.toneFor === undefined ? config.tone : config.toneFor(row)) ?? DEFAULT_BAR_TONE;
}

/** A function writing an amount in `input`'s number format for `locale`. */
export function useBarWriter(input: NumberFormatInput | undefined, locale: string): (amount: number) => string {
  const spec = React.useMemo(() => NumberFormatSpecSchema.parse(input ?? {}), [input]);
  return React.useCallback(
    (amount: number): string => formatResultText(formatNumberValue(amount, spec, locale), String(amount)),
    [spec, locale],
  );
}

/** The props of {@link BarRoot}. */
interface BarRootProps extends React.ComponentProps<"span"> {
  readonly variant: string;
  readonly format: DataTableCellFormat;
}

/** The root of every drawn bar: the variant, the density's text size and room for the value beside the track. */
export function BarRoot({ variant, format, className, ...props }: BarRootProps): React.JSX.Element {
  return (
    <span
      data-slot="cell-bar"
      data-variant={variant}
      className={cn("inline-flex items-center gap-2 tabular-nums", CELL_TEXT_CLASS[format.density], className)}
      {...props}
    />
  );
}

/** The props of {@link BarTrack}. */
interface BarTrackProps {
  /** The track's accessible name: the whole reading. */
  readonly name: string;
  readonly format: DataTableCellFormat;
  readonly className?: string | undefined;
  readonly children: React.ReactNode;
}

/** The track: one `img` named with the reading, as wide and as thick as the density's chart. */
export function BarTrack({ name, format, className, children }: BarTrackProps): React.JSX.Element {
  return (
    <span
      role="img"
      aria-label={name}
      data-slot="cell-bar-track"
      className={cn(
        "relative inline-block shrink-0 overflow-hidden rounded-sm bg-muted/60 forced-colors:outline-1 forced-colors:-outline-offset-1 forced-colors:outline-[color:GrayText]",
        className,
      )}
      style={{ width: CELL_CHART_WIDTH_PX[format.density], height: barThickness(CELL_CHART_HEIGHT_PX[format.density]) }}
    >
      {children}
    </span>
  );
}

/** The target's tick across the track, at `fraction` of it from the inline start. */
export function BarTargetTick({ fraction }: { readonly fraction: number }): React.JSX.Element {
  return (
    <span
      data-slot="cell-bar-target"
      className="absolute inset-y-0 w-0.5 bg-foreground forced-colors:bg-[CanvasText]"
      style={{ insetInlineStart: `calc(${String(fraction * 100)}% - 1px)` }}
    />
  );
}
