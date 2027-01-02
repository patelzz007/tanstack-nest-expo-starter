"use client";

// ============================================
// data-table-cells/strip/strip-axis.tsx — marks on an axis every row shares: a swarm, and a span
// ============================================
// The `swarm` and `span` variants of the strip renderer. The column gives the axis (`min`…`max`), so every row is drawn
// on the same scale and rows compare down the column. A swarm is one `img` of dots ("8 marks from 45 to 98, on a scale
// of 0 to 100"); a span is one `img` of a bar from a start to an end ("From 3 Feb 2027 to 30 Jun 2027"). Both run with
// the reading direction: the swarm's SVG is mirrored and the span uses logical insets in a right-to-left table.

import { useUiKitLabels } from "@repo/ui/components/ui-kit-labels-provider";
import { cn } from "cn";
import * as React from "react";

import { DEFAULT_DATA_TABLE_CELL_LABELS } from "../shared/cell-labels";
import type { DataTableCellDensity } from "../shared/cell-types";
import { axisFraction, swarmLayout, type StripAxis, type SwarmBox } from "./strip-geometry";

/** A swarm mark's radius, in pixels, at each density. */
const SWARM_RADIUS_PX: Readonly<Record<DataTableCellDensity, number>> = { compact: 2, default: 2.5, spacious: 3 };

/** The props of {@link StripSwarmMark}. */
interface StripSwarmMarkProps {
  readonly points: readonly number[];
  readonly axis: StripAxis;
  readonly threshold: number | null;
  readonly box: SwarmBox;
  readonly density: DataTableCellDensity;
  readonly toneClass: string;
  /** `amount` written in the column's format. */
  readonly write: (amount: number) => string;
}

/** A swarm: the row's points as dots on the shared axis, stepped out of each other's way, with an optional threshold. */
export function StripSwarmMark({
  points,
  axis,
  threshold,
  box,
  density,
  toneClass,
  write,
}: StripSwarmMarkProps): React.JSX.Element {
  const labels = useUiKitLabels("dataTableCells", DEFAULT_DATA_TABLE_CELL_LABELS);
  const radius = SWARM_RADIUS_PX[density];
  const dots = swarmLayout(points, axis, box, radius);
  const name = labels.stripSwarm(
    points.length,
    write(Math.min(...points)),
    write(Math.max(...points)),
    write(axis.min),
    write(axis.max),
  );
  const padding = radius + 1;
  const thresholdX = threshold === null ? null : padding + axisFraction(threshold, axis) * (box.width - 2 * padding);
  return (
    <svg
      role="img"
      aria-label={name}
      data-slot="cell-strip-swarm"
      width={box.width}
      height={box.height}
      viewBox={`0 0 ${String(box.width)} ${String(box.height)}`}
      className={cn("block shrink-0 overflow-visible rtl:-scale-x-100", toneClass)}
    >
      <line x1={0} x2={box.width} y1={box.height / 2} y2={box.height / 2} strokeWidth={1} className="stroke-border" />
      {thresholdX === null ? null : (
        <line
          data-slot="cell-strip-threshold"
          x1={thresholdX}
          x2={thresholdX}
          y1={0}
          y2={box.height}
          strokeWidth={1}
          strokeDasharray="2 2"
          className="stroke-foreground/60"
        />
      )}
      {dots.map((dot, index) => (
        <circle
          // The dots come out sorted, so their position in the layout is stable for the same points.
          key={String(index)}
          data-slot="cell-strip-dot"
          cx={dot.x}
          cy={dot.y}
          r={radius}
          className="fill-current stroke-background opacity-80"
          strokeWidth={0.5}
        />
      ))}
    </svg>
  );
}

/** The props of {@link StripSpanMark}. */
interface StripSpanMarkProps {
  readonly start: number;
  readonly end: number;
  readonly axis: StripAxis;
  readonly marker: number | null;
  readonly widthPx: number;
  readonly heightPx: number;
  readonly toneClass: string;
  /** `amount` written in the column's format. */
  readonly write: (amount: number) => string;
}

/** A span: a bar from `start` to `end` on the shared axis, with an optional marker (such as today). */
export function StripSpanMark({
  start,
  end,
  axis,
  marker,
  widthPx,
  heightPx,
  toneClass,
  write,
}: StripSpanMarkProps): React.JSX.Element {
  const labels = useUiKitLabels("dataTableCells", DEFAULT_DATA_TABLE_CELL_LABELS);
  const from = axisFraction(start, axis);
  const to = axisFraction(end, axis);
  return (
    <span
      role="img"
      aria-label={labels.stripSpan(write(start), write(end))}
      data-slot="cell-strip-span"
      className="relative inline-block shrink-0 rounded-sm bg-muted/60 forced-colors:outline-1 forced-colors:-outline-offset-1 forced-colors:outline-[color:GrayText]"
      style={{ width: widthPx, height: heightPx }}
    >
      <span
        data-slot="cell-strip-span-fill"
        className={cn("absolute inset-y-0 rounded-sm bg-current forced-colors:bg-[CanvasText]", toneClass)}
        style={{ insetInlineStart: `${String(from * 100)}%`, width: `max(2px, ${String((to - from) * 100)}%)` }}
      />
      {marker === null ? null : (
        <span
          data-slot="cell-strip-marker"
          className="absolute -inset-y-0.5 w-0.5 bg-foreground forced-colors:bg-[CanvasText]"
          style={{ insetInlineStart: `calc(${String(axisFraction(marker, axis) * 100)}% - 1px)` }}
        />
      )}
    </span>
  );
}
