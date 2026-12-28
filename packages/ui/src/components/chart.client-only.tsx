import type { ChartContainer } from "@repo/ui/components/chart";
import { Skeleton } from "@repo/ui/components/skeleton";
import { SkeletonRegion } from "@repo/ui/components/skeleton-region";
import { useIsClient } from "@repo/ui/hooks/use-is-client";
import { cn } from "cn";
import * as React from "react";

export type ChartContainerClientOnlyProps = React.ComponentProps<typeof ChartContainer>;

/**
 * The chart's box while recharts loads, and its server output: one bone at exactly the
 * container's size (`flex aspect-video`, then the caller's sizing classes).
 */
function ChartContainerSkeleton({ className }: { readonly className: string | undefined }): React.JSX.Element {
  return (
    <SkeletonRegion data-slot="chart-skeleton" className={cn("flex aspect-video", className)}>
      <Skeleton className="size-full rounded-lg" />
    </SkeletonRegion>
  );
}

const LazyChartContainer = React.lazy(async () => {
  const module = await import("@repo/ui/components/chart");
  return { default: module.ChartContainer };
});

/**
 * `ChartContainer` without recharts' container in the page's first bundle: the server and the
 * hydrating client render a bone the container's size, and the chart replaces it once its chunk
 * loads. The split pays off only when the recharts marks passed as children are not also imported
 * eagerly by the page.
 */
export default function ChartContainerClientOnly({ className, ...props }: ChartContainerClientOnlyProps): React.JSX.Element {
  const isClient = useIsClient();
  const skeleton = <ChartContainerSkeleton className={className} />;
  return isClient ? (
    <React.Suspense fallback={skeleton}>
      <LazyChartContainer className={className} {...props} />
    </React.Suspense>
  ) : (
    skeleton
  );
}
