"use client";

// ============================================
// data-table-cells/bar/bar-split.tsx — a split bar: two values in one cell, one lane each
// ============================================
// PRESETS.md's `bar:split` (ours: Freight Cargo Services' headhaul and backhaul per lane). The cell's value and a
// second value from the row are drawn as two thin bars on the same scale, one above the other, so they compare at a
// glance. The lanes differ by position as well as tone, both values are written beside the track ("120 / 80"), and
// the name says what each is ("Headhaul 120, Backhaul 80").

import type { CellScalar, CellTone } from "@repo/ui-kit-logic";
import { useUiKitLabels } from "@repo/ui/components/ui-kit-labels-provider";
import { cn } from "cn";
import * as React from "react";

import type { DataTableCellFormat } from "../shared/cell-format-context";
import { DEFAULT_DATA_TABLE_CELL_LABELS } from "../shared/cell-labels";
import { readCellNumber, readFiniteNumber } from "../shared/cell-number";
import { CellPlaceholder } from "../shared/cell-placeholder";
import { TONE_TEXT_CLASS } from "../shared/cell-style";
import { barFraction, readBarDomain, type BarDomain } from "./bar-geometry";
import { BarRoot, BarTrack, barMaxOf, barToneOf, useBarWriter, type BarScaleConfig } from "./bar-parts";

/** A split bar. The cell's value is the first; `tone` and `toneFor` colour the first lane. */
export interface BarSplitCellConfig<TRow> extends BarScaleConfig<TRow> {
  readonly variant: "split";
  /** The row's second value, e.g. the backhaul beside the headhaul. `null` draws an empty second lane. */
  readonly second: (row: TRow) => number | null | undefined;
  /** What each value is, for the name: `{ first: "Headhaul", second: "Backhaul" }`. */
  readonly labels: { readonly first: string; readonly second: string };
  /** The second lane's semantic tone. Default `neutral`. */
  readonly secondTone?: CellTone | undefined;
}

/** The default tone of a split bar's second lane. */
const DEFAULT_SECOND_TONE: CellTone = "neutral";

/** One lane of a split bar: a muted track and a toned bar from the minimum. */
function SplitLane({
  lane,
  value,
  domain,
  tone,
}: {
  readonly lane: "first" | "second";
  readonly value: number | null;
  readonly domain: BarDomain;
  readonly tone: CellTone;
}): React.JSX.Element {
  return (
    <span
      data-slot="cell-bar-lane"
      data-lane={lane}
      className="relative block flex-1 overflow-hidden rounded-[1px] bg-muted/60 forced-colors:outline-1 forced-colors:-outline-offset-1 forced-colors:outline-[color:GrayText]"
    >
      {value === null ? null : (
        <span
          data-slot="cell-bar-fill"
          className={cn("absolute inset-y-0 start-0 bg-current forced-colors:bg-[CanvasText]", TONE_TEXT_CLASS[tone])}
          style={{ width: `${String(barFraction(value, domain) * 100)}%` }}
        />
      )}
    </span>
  );
}

/** The props of {@link SplitBar}. */
interface SplitBarProps<TRow> {
  readonly row: TRow;
  readonly value: CellScalar;
  readonly config: BarSplitCellConfig<TRow>;
  readonly format: DataTableCellFormat;
  readonly className: string | undefined;
}

/** A split bar: the first value's lane above the second's, both on the column's scale. */
export function SplitBar<TRow>({ row, value, config, format, className }: SplitBarProps<TRow>): React.JSX.Element {
  const labels = useUiKitLabels("dataTableCells", DEFAULT_DATA_TABLE_CELL_LABELS);
  const write = useBarWriter(config.format, format.region.locale);
  const domain = readBarDomain(config.min ?? 0, barMaxOf(row, config), "value");
  const read = readCellNumber(value);
  if (read.kind !== "number") {
    return <CellPlaceholder reason={read.kind} className={className} />;
  }
  if (domain === null) {
    return <CellPlaceholder reason="invalid" className={className} />;
  }

  const second = readFiniteNumber(config.second(row));
  const firstText = write(read.value);
  const secondText = second === null ? null : write(second);
  const name = [
    labels.labelledValue(config.labels.first, firstText),
    secondText === null ? null : labels.labelledValue(config.labels.second, secondText),
  ]
    .filter((part): part is string => part !== null)
    .join(labels.listSeparator);

  return (
    <BarRoot variant="split" format={format} className={className}>
      <BarTrack name={name} format={format} className="flex flex-col gap-px bg-transparent">
        <SplitLane lane="first" value={read.value} domain={domain} tone={barToneOf(row, config)} />
        <SplitLane lane="second" value={second} domain={domain} tone={config.secondTone ?? DEFAULT_SECOND_TONE} />
      </BarTrack>
      {config.showValue === false ? null : (
        <span aria-hidden="true">{secondText === null ? firstText : `${firstText} / ${secondText}`}</span>
      )}
    </BarRoot>
  );
}
