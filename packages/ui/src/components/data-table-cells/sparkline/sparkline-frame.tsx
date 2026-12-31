"use client";

// ============================================
// data-table-cells/sparkline/sparkline-frame.tsx — the root and the named SVG every drawn sparkline shares
// ============================================
// One `img` named with the reading, sized to the density's chart box and toned. Time runs with the reading direction,
// so the drawing is mirrored in a right-to-left table.

import type { CellTone } from "@repo/ui-kit-logic";
import { cn } from "cn";
import * as React from "react";

import { TONE_TEXT_CLASS } from "../shared/cell-style";
import type { SparklineBox } from "./sparkline-geometry";

/** The props of {@link SparklineFrame}. */
export interface SparklineFrameProps {
  readonly variant: string;
  readonly name: string;
  readonly box: SparklineBox;
  readonly tone: CellTone;
  readonly className: string | undefined;
  readonly children: React.ReactNode;
}

/** The sparkline's root and its SVG: one `img` named `name`, mirrored right to left, holding the variant's marks. */
export function SparklineFrame({ variant, name, box, tone, className, children }: SparklineFrameProps): React.JSX.Element {
  return (
    <span data-slot="cell-sparkline" data-variant={variant} className={cn("inline-flex items-center", className)}>
      <svg
        role="img"
        aria-label={name}
        width={box.width}
        height={box.height}
        viewBox={`0 0 ${box.width} ${box.height}`}
        className={cn("block shrink-0 overflow-visible rtl:-scale-x-100", TONE_TEXT_CLASS[tone])}
      >
        {children}
      </svg>
    </span>
  );
}
