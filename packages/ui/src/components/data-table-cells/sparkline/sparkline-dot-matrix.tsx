"use client";

// ============================================
// data-table-cells/sparkline/sparkline-dot-matrix.tsx — a series as a matrix of dots, each graded by its value
// ============================================
// PRESETS.md's `sparkline:dot-matrix` (Product Scorecard's ten markets, the Balanced Scorecard's KPI history, Store
// KPIs' monthly change). Each point is a dot on a one-to-four-row grid that fills column by column, oldest first, so
// time runs with the reading direction and a right-to-left table mirrors it. A dot's level shows twice: its tint, a
// step of the tone, and its size, so colour is never the only signal; the name says the count, the range and the
// latest value ("12 values from 3 to 9, latest 7").

import type { CellTone } from "@repo/ui-kit-logic";
import { useUiKitLabels } from "@repo/ui/components/ui-kit-labels-provider";
import { cn } from "cn";
import * as React from "react";

import { heatLevelClass } from "../heatmap/heatmap-geometry";
import { DEFAULT_DATA_TABLE_CELL_LABELS, type HeatLevel } from "../shared/cell-labels";
import { CellPlaceholder } from "../shared/cell-placeholder";
import { dotMatrixGrading, dotMatrixLayout, dotMatrixLevelOf, type DotMatrixScale } from "./sparkline-dot-matrix-geometry";
import type { SparklineBox } from "./sparkline-geometry";

/** The props of {@link SparklineDotMatrixChart}. */
export interface SparklineDotMatrixChartProps {
  readonly series: readonly number[];
  /** The series' last point, which is always drawn. */
  readonly last: number;
  readonly rows: number | undefined;
  readonly scale: DotMatrixScale;
  readonly box: SparklineBox;
  readonly tone: CellTone;
  readonly write: (amount: number) => string;
  readonly className: string | undefined;
}

/** A dot's diameter at each level, as a share of the space it has: larger as the level rises. */
const LEVEL_SIZE: Readonly<Record<HeatLevel, number>> = {
  veryLow: 0.4,
  low: 0.55,
  medium: 0.7,
  high: 0.85,
  veryHigh: 1,
};

/** The gap between dots, in pixels. */
const DOT_GAP_PX = 1;

/** A dot matrix: a dot per point, tinted and sized by its level; invalid for rows, an axis or cut points it cannot read. */
export function SparklineDotMatrixChart({
  series,
  last,
  rows,
  scale,
  box,
  tone,
  write,
  className,
}: SparklineDotMatrixChartProps): React.JSX.Element {
  const labels = useUiKitLabels("dataTableCells", DEFAULT_DATA_TABLE_CELL_LABELS);
  const layout = dotMatrixLayout(series, rows, box);
  const grading = layout === null ? null : dotMatrixGrading(layout.shown, scale);
  if (layout === null || grading === null) {
    return <CellPlaceholder reason="invalid" className={className} />;
  }
  const { shown, pitch } = layout;
  const name = labels.dotMatrix(shown.length, write(Math.min(...shown)), write(Math.max(...shown)), write(last));

  return (
    <span data-slot="cell-sparkline" data-variant="dot-matrix" className={cn("inline-flex items-center", className)}>
      <span
        role="img"
        aria-label={name}
        data-slot="cell-sparkline-matrix"
        className="grid shrink-0 grid-flow-col"
        style={{
          gridTemplateRows: `repeat(${String(layout.rows)}, ${String(pitch)}px)`,
          gridAutoColumns: `${String(pitch)}px`,
        }}
      >
        {shown.map((value, index) => {
          const level = dotMatrixLevelOf(value, grading);
          const size = Math.max(1, Math.round((pitch - DOT_GAP_PX) * LEVEL_SIZE[level]));
          return (
            <span
              // The points are the row's, in order: a point's position is its identity.
              key={String(index)}
              className="flex items-center justify-center"
            >
              <span
                data-slot="cell-sparkline-matrix-dot"
                data-level={level}
                className={cn("block rounded-full", heatLevelClass(tone, level), "forced-colors:bg-[CanvasText]")}
                style={{ width: `${String(size)}px`, height: `${String(size)}px` }}
              />
            </span>
          );
        })}
      </span>
    </span>
  );
}
