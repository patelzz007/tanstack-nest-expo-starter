"use client";

import { useUiKitLabels } from "@repo/ui/components/ui-kit-labels-provider";
import { cn } from "cn";
import * as React from "react";

/** The copy of a `SkeletonRegion`. */
export interface SkeletonRegionLabels {
  /** What a screen reader announces while the region's content loads, e.g. "Loading…" or "Loading claims…". */
  readonly loading: string;
}

const DEFAULT_LABELS: SkeletonRegionLabels = { loading: "Loading…" };

export interface SkeletonRegionProps extends Omit<React.ComponentProps<"div">, "role" | "aria-busy" | "aria-live"> {
  /** Per-usage override of the announcement — name what is loading when the page knows it. */
  readonly labels?: SkeletonRegionLabels | undefined;
}

/**
 * The accessible frame around any loading skeleton: one polite `status`
 * announcement for the whole region, while the bones themselves stay out of
 * the accessibility tree. The region holds back for a beat before it fades in
 * (`skeleton-region` in styles/components.css), so a fast load never flashes.
 *
 * Layout classes passed in `className` apply to the bones directly — the
 * hidden wrapper is `display: contents`, and the announcement is `sr-only`
 * (absolutely positioned), so it never takes a grid cell or flex slot.
 * Space children with flex/grid `gap`: `space-y-*` targets direct children,
 * and the only direct child here is the hidden wrapper, so it has no effect.
 */
export const SkeletonRegion = React.forwardRef<HTMLDivElement, SkeletonRegionProps>(function SkeletonRegion(
  { className, labels: labelsProp, children, ...props },
  ref,
): React.JSX.Element {
  const labels = useUiKitLabels("skeletonRegion", DEFAULT_LABELS, labelsProp);
  return (
    <div
      ref={ref}
      role="status"
      aria-live="polite"
      aria-busy="true"
      data-slot="skeleton-region"
      className={cn("skeleton-region", className)}
      {...props}
    >
      <span className="sr-only">{labels.loading}</span>
      <div aria-hidden="true" className="contents">
        {children}
      </div>
    </div>
  );
});
SkeletonRegion.displayName = "SkeletonRegion";
