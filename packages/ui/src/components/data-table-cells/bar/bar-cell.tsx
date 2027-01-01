"use client";

// ============================================
// data-table-cells/bar/bar-cell.tsx — an in-cell bar: a value, a diverging change, a bullet, a split or a stack
// ============================================
// Spec §5.9 (bar renderer) and PRESETS.md's bar variants. A `value` bar compares the cell's value with a maximum (fixed
// or per row); a `diverging` bar grows from a centre zero line, so negative values extend the other way in their own
// tone; an optional target tick makes either a simple bullet. The `bullet`, `split` and `stacked` variants (ours) are in
// their own files, each with its own typed config: the config is a union discriminated by `variant`. The track is
// one `img` named with the reading ("950 of 1,000"), and the visible value keeps its sign, so colour is never the only
// signal. Offsets are logical, so a right-to-left table mirrors every variant.

import type { CellScalar, CellTone } from "@repo/ui-kit-logic";
import { useUiKitLabels } from "@repo/ui/components/ui-kit-labels-provider";
import { cn } from "cn";
import * as React from "react";

import { useDataTableCellFormat, type DataTableCellFormat } from "../shared/cell-format-context";
import { DEFAULT_DATA_TABLE_CELL_LABELS } from "../shared/cell-labels";
import { readCellNumber, readFiniteNumber } from "../shared/cell-number";
import { CellPlaceholder } from "../shared/cell-placeholder";
import { TONE_TEXT_CLASS } from "../shared/cell-style";
import type { DataTableCellProps } from "../shared/cell-types";
import { BulletBar, type BarBulletCellConfig } from "./bar-bullet";
import { barFraction, barSpan, readBarDomain } from "./bar-geometry";
import { BarRoot, BarTargetTick, BarTrack, barMaxOf, barToneOf, useBarWriter, type BarScaleConfig } from "./bar-parts";
import { SplitBar, type BarSplitCellConfig } from "./bar-split";
import { StackedBar, type BarStackedCellConfig } from "./bar-stacked";

export type { BarBulletCellConfig, BulletBand } from "./bar-bullet";
export { MAX_BULLET_BANDS } from "./bar-geometry";
export type { BarScaleConfig } from "./bar-parts";
export type { BarSplitCellConfig } from "./bar-split";
export { MAX_BAR_SEGMENTS, type BarSegment, type BarStackedCellConfig } from "./bar-stacked";

/**
 * `value` a bar from the minimum (the default); `diverging` a bar from a zero line; `bullet` a value bar over
 * qualitative bands with a target; `split` two values in two lanes; `stacked` several parts of a whole.
 */
export type BarCellVariant = "value" | "diverging" | "bullet" | "split" | "stacked";

/** A `value` or `diverging` bar. */
export interface BarValueCellConfig<TRow> extends BarScaleConfig<TRow> {
  /** Where the bar grows from. Default `value`. */
  readonly variant?: "value" | "diverging" | undefined;
  /** A target drawn as a tick and named, for every row. */
  readonly target?: number | undefined;
  /** A per-row target; wins over `target` when given, and `null` means that row has none. */
  readonly targetFor?: ((row: TRow) => number | null | undefined) | undefined;
  /** The tone of a `diverging` bar below zero. Default `danger`. */
  readonly negativeTone?: CellTone | undefined;
}

/** The configuration of {@link BarCell}: one of its variants. */
export type BarCellConfig<TRow> =
  | BarValueCellConfig<TRow>
  | BarBulletCellConfig<TRow>
  | BarSplitCellConfig<TRow>
  | BarStackedCellConfig<TRow>;

/** The default tone of a diverging bar below zero. */
const DEFAULT_NEGATIVE_BAR_TONE: CellTone = "danger";

/** The props of {@link ValueBar}. */
interface ValueBarProps<TRow> {
  readonly row: TRow;
  readonly value: CellScalar;
  readonly config: BarValueCellConfig<TRow>;
  readonly format: DataTableCellFormat;
  readonly className: string | undefined;
}

/** A `value` or `diverging` bar, with an optional target tick. */
function ValueBar<TRow>({ row, value, config, format, className }: ValueBarProps<TRow>): React.JSX.Element {
  const labels = useUiKitLabels("dataTableCells", DEFAULT_DATA_TABLE_CELL_LABELS);
  const write = useBarWriter(config.format, format.region.locale);
  const variant = config.variant ?? "value";
  const max = barMaxOf(row, config);
  const domain = readBarDomain(config.min ?? (variant === "value" ? 0 : -max), max, variant);
  const read = readCellNumber(value);
  if (read.kind !== "number") {
    return <CellPlaceholder reason={read.kind} className={className} />;
  }
  if (domain === null) {
    return <CellPlaceholder reason="invalid" className={className} />;
  }

  const valueText = write(read.value);
  const target = readFiniteNumber(config.targetFor === undefined ? config.target : config.targetFor(row));
  const name =
    target === null
      ? labels.bar(valueText, write(domain.max))
      : labels.progressWithTarget(valueText, write(domain.max), write(target));
  const negative = variant === "diverging" && read.value < domain.baseline;
  const tone = negative ? (config.negativeTone ?? DEFAULT_NEGATIVE_BAR_TONE) : barToneOf(row, config);
  const span = barSpan(read.value, domain);

  return (
    <BarRoot variant={variant} format={format} className={className} data-negative={negative}>
      <BarTrack name={name} format={format}>
        <span
          data-slot="cell-bar-fill"
          className={cn("absolute inset-y-0 rounded-sm bg-current forced-colors:bg-[CanvasText]", TONE_TEXT_CLASS[tone])}
          style={{ insetInlineStart: `${String(span.start * 100)}%`, width: `${String(span.size * 100)}%` }}
        />
        {variant === "diverging" ? (
          <span
            data-slot="cell-bar-zero"
            className="absolute inset-y-0 w-px bg-foreground/40 forced-colors:bg-[CanvasText]"
            style={{ insetInlineStart: `calc(${String(barFraction(domain.baseline, domain) * 100)}% - 0.5px)` }}
          />
        ) : null}
        {target === null ? null : <BarTargetTick fraction={barFraction(target, domain)} />}
      </BarTrack>
      {config.showValue === false ? null : <span aria-hidden="true">{valueText}</span>}
    </BarRoot>
  );
}

/**
 * A bar cell: the value as a bar against the maximum, from the minimum or (diverging) from zero, a bullet over bands,
 * two lanes or a stack of parts, with the formatted value beside it. A missing value shows the empty placeholder; text,
 * a non-finite number or a range whose maximum is not above its minimum shows the invalid one.
 */
export function BarCell<TRow>({
  row,
  value,
  config,
  density,
  className,
}: DataTableCellProps<TRow, BarCellConfig<TRow>>): React.JSX.Element {
  const format = useDataTableCellFormat(density);
  switch (config.variant) {
    case undefined:
    case "value":
    case "diverging":
      return <ValueBar row={row} value={value} config={config} format={format} className={className} />;
    case "bullet":
      return <BulletBar row={row} value={value} config={config} format={format} className={className} />;
    case "split":
      return <SplitBar row={row} value={value} config={config} format={format} className={className} />;
    case "stacked":
      return <StackedBar row={row} config={config} format={format} className={className} />;
  }
}
