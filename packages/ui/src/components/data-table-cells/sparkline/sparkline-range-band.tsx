"use client";

// ============================================
// data-table-cells/sparkline/sparkline-range-band.tsx — a series as the band it moved in, with the latest value marked
// ============================================
// PRESETS.md's `sparkline:range-band` (Brand Benchmark: each brand's monthly range). The band runs from the series'
// lowest to highest value on an axis the column can share, so rows compare; a tall tick marks the latest value. The
// name says the range and the latest value ("Range 4 to 10, latest 6"), so neither the band nor the tick is the only
// signal.

import type { CellTone } from "@repo/ui-kit-logic";
import { useUiKitLabels } from "@repo/ui/components/ui-kit-labels-provider";
import * as React from "react";

import { DEFAULT_DATA_TABLE_CELL_LABELS } from "../shared/cell-labels";
import { CellPlaceholder } from "../shared/cell-placeholder";
import { SparklineFrame } from "./sparkline-frame";
import { sparklineRangeBand, type SparklineAxis, type SparklineBox } from "./sparkline-geometry";

/** The props of {@link SparklineRangeBandChart}. */
export interface SparklineRangeBandChartProps {
  readonly series: readonly number[];
  readonly last: number;
  readonly axis: SparklineAxis;
  readonly box: SparklineBox;
  readonly tone: CellTone;
  readonly write: (amount: number) => string;
  readonly className: string | undefined;
}

/** The latest value's tick width, in pixels. */
const LATEST_TICK_PX = 2;

/** A range band: a baseline, the band the series moved in and a tick at the latest value; invalid for an unreadable axis. */
export function SparklineRangeBandChart({
  series,
  last,
  axis,
  box,
  tone,
  write,
  className,
}: SparklineRangeBandChartProps): React.JSX.Element {
  const labels = useUiKitLabels("dataTableCells", DEFAULT_DATA_TABLE_CELL_LABELS);
  const band = sparklineRangeBand(series, last, axis, box);
  if (band === null) {
    return <CellPlaceholder reason="invalid" className={className} />;
  }
  return (
    <SparklineFrame
      variant="range-band"
      name={labels.rangeBand(write(band.low), write(band.high), write(last))}
      box={box}
      tone={tone}
      className={className}
    >
      <rect
        data-slot="cell-sparkline-baseline"
        x={0}
        y={box.height / 2 - 0.5}
        width={box.width}
        height={1}
        className="fill-muted-foreground/40"
      />
      <rect
        data-slot="cell-sparkline-band"
        x={band.x}
        y={box.height / 4}
        width={band.width}
        height={box.height / 2}
        rx={1}
        className="fill-current opacity-35"
      />
      <rect
        data-slot="cell-sparkline-latest"
        x={band.latestX - LATEST_TICK_PX / 2}
        y={0}
        width={LATEST_TICK_PX}
        height={box.height}
        className="fill-current"
      />
    </SparklineFrame>
  );
}
