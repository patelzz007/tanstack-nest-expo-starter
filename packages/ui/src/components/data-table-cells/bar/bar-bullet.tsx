"use client";

// ============================================
// data-table-cells/bar/bar-bullet.tsx — a bullet bar: a value over qualitative bands, against a target
// ============================================
// PRESETS.md's `bar:bullet` (ours: Ad Campaign Performance's ROAS, Factory Scorecard's OTIF on a shared scale, Category
// Forecast's outlook vs plan, Stock Mix's share vs target). A thin value bar runs over up to five bands (poor, fair,
// good …), darkest first, with the target as a tall tick. The name says the value against the target and the band it
// falls in ("72% of target 80%, fair"), so neither the bands' shades nor the tick's place is the only signal.

import type { CellScalar } from "@repo/ui-kit-logic";
import { useUiKitLabels } from "@repo/ui/components/ui-kit-labels-provider";
import { cn } from "cn";
import * as React from "react";

import type { DataTableCellFormat } from "../shared/cell-format-context";
import { DEFAULT_DATA_TABLE_CELL_LABELS } from "../shared/cell-labels";
import { perRowOption, readCellNumber, readFiniteNumber } from "../shared/cell-number";
import { CellPlaceholder } from "../shared/cell-placeholder";
import { TONE_TEXT_CLASS } from "../shared/cell-style";
import { barFraction, bulletBandOf, bulletBandSpans, readBarDomain, readBulletBands, type BulletBand } from "./bar-geometry";
import { BarRoot, BarTargetTick, BarTrack, barMaxOf, barToneOf, useBarWriter, type BarScaleConfig } from "./bar-parts";

export type { BulletBand } from "./bar-geometry";

/** A bullet bar. */
export interface BarBulletCellConfig<TRow> extends BarScaleConfig<TRow> {
  readonly variant: "bullet";
  /** The target, for every row: a tall tick, and "of target …" in the name. */
  readonly target?: number | undefined;
  /** A per-row target; wins over `target` when given, and `null` means that row has none. */
  readonly targetFor?: ((row: TRow) => number | null | undefined) | undefined;
  /**
   * Up to five qualitative bands, lowest first: each runs from the one before up to `upTo` and is named (`"Fair"`); a
   * value past the last is in the last. Bands out of order, unnamed or more than five show the invalid placeholder.
   */
  readonly bands?: readonly BulletBand[] | undefined;
}

/** Each band's shade, darkest (lowest) first: steps of the foreground token. */
const BAND_CLASSES: readonly string[] = [
  "bg-foreground/30",
  "bg-foreground/20",
  "bg-foreground/12",
  "bg-foreground/6",
  "bg-foreground/3",
];

/** The props of {@link BulletBar}. */
interface BulletBarProps<TRow> {
  readonly row: TRow;
  readonly value: CellScalar;
  readonly config: BarBulletCellConfig<TRow>;
  readonly format: DataTableCellFormat;
  readonly className: string | undefined;
}

/** A bullet bar: the bands, the value as a thin bar from the minimum, and the target tick. */
export function BulletBar<TRow>({ row, value, config, format, className }: BulletBarProps<TRow>): React.JSX.Element {
  const labels = useUiKitLabels("dataTableCells", DEFAULT_DATA_TABLE_CELL_LABELS);
  const write = useBarWriter(config.format, format.region.locale);
  const domain = readBarDomain(config.min ?? 0, barMaxOf(row, config), "value");
  const bands = readBulletBands(config.bands);
  const read = readCellNumber(value);
  if (read.kind !== "number") {
    return <CellPlaceholder reason={read.kind} className={className} />;
  }
  if (domain === null || bands === null) {
    return <CellPlaceholder reason="invalid" className={className} />;
  }

  const valueText = write(read.value);
  const target = readFiniteNumber(perRowOption(row, config.target, config.targetFor));
  const band = bulletBandOf(read.value, bands);
  const name = [
    target === null ? labels.bar(valueText, write(domain.max)) : labels.ofTarget(valueText, write(target)),
    band === null ? null : band.label,
  ]
    .filter((part): part is string => part !== null)
    .join(labels.listSeparator);

  return (
    <BarRoot variant="bullet" format={format} className={className} data-band={band?.label}>
      <BarTrack name={name} format={format}>
        {bulletBandSpans(bands, domain).map((span, index) => (
          <span
            // The bands are the column's, in order: a band's position is its identity.
            key={String(index)}
            data-slot="cell-bar-band"
            className={cn("absolute inset-y-0", BAND_CLASSES.at(index))}
            style={{ insetInlineStart: `${String(span.start * 100)}%`, width: `${String(span.size * 100)}%` }}
          />
        ))}
        <span
          data-slot="cell-bar-fill"
          className={cn(
            "absolute inset-y-[30%] start-0 rounded-[1px] bg-current forced-colors:bg-[CanvasText]",
            TONE_TEXT_CLASS[barToneOf(row, config)],
          )}
          style={{ width: `${String(barFraction(read.value, domain) * 100)}%` }}
        />
        {target === null ? null : <BarTargetTick fraction={barFraction(target, domain)} />}
      </BarTrack>
      {config.showValue === false ? null : <span aria-hidden="true">{valueText}</span>}
    </BarRoot>
  );
}
