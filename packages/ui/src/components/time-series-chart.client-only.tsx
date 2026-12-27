import {
  ChartStateFrame,
  CHART_LOADING,
  DEFAULT_CHART_FRAME_HEIGHT,
  type ChartFrameHeight,
} from "@repo/ui/components/analytics-panel";
import { Skeleton } from "@repo/ui/components/skeleton";
import { SkeletonRegion } from "@repo/ui/components/skeleton-region";
import type { TimeSeriesChart, TimeSeriesChartProps } from "@repo/ui/components/time-series-chart";
import { useIsClient } from "@repo/ui/hooks/use-is-client";
import { cn } from "cn";
import * as React from "react";

/** What the skeleton mirrors of the chart's props. */
interface TimeSeriesChartSkeletonProps {
  readonly height: ChartFrameHeight;
  readonly hasLegend: boolean;
  readonly className: string | undefined;
}

/** More than one series draws a legend above the plot. */
const LEGEND_SERIES_THRESHOLD = 1;

/**
 * The chart's frame while recharts loads — and its server output: the legend
 * row (when the chart has one), the plot at the chart's `height` (the
 * `ChartStateFrame` loading bone, the same box the chart itself uses for its
 * loading state) and the "show as table" line, laid out like the `<figure>`.
 */
function TimeSeriesChartSkeleton({ height, hasLegend, className }: TimeSeriesChartSkeletonProps): React.JSX.Element {
  return (
    <SkeletonRegion data-slot="time-series-chart-skeleton" className={cn("flex min-w-0 flex-col gap-3", className)}>
      {hasLegend ? <Skeleton variant="text" className="h-4 w-40" /> : null}
      <ChartStateFrame state={CHART_LOADING} height={height}>
        {null}
      </ChartStateFrame>
      <Skeleton variant="text" className="h-4 w-24" />
    </SkeletonRegion>
  );
}

/**
 * The chart module, behind a render prop: the loaded component stays generic over the series
 * keys, so the caller's `TKey` reaches it unchanged.
 */
interface TimeSeriesChartHostProps {
  readonly render: (chart: typeof TimeSeriesChart) => React.JSX.Element;
}

const LazyTimeSeriesChartHost = React.lazy(async () => {
  const module = await import("@repo/ui/components/time-series-chart");
  return {
    default: function TimeSeriesChartHost({ render }: TimeSeriesChartHostProps): React.JSX.Element {
      return render(module.TimeSeriesChart);
    },
  };
});

/**
 * `TimeSeriesChart` without recharts in the page's first bundle: the server and the hydrating
 * client render a skeleton sized from `height`, and the chart replaces it once its chunk loads.
 */
export default function TimeSeriesChartClientOnly<TKey extends string>(props: TimeSeriesChartProps<TKey>): React.JSX.Element {
  const { height = DEFAULT_CHART_FRAME_HEIGHT, series, className } = props;
  const isClient = useIsClient();
  const skeleton = (
    <TimeSeriesChartSkeleton height={height} hasLegend={series.length > LEGEND_SERIES_THRESHOLD} className={className} />
  );
  const render = React.useCallback((Chart: typeof TimeSeriesChart): React.JSX.Element => <Chart {...props} />, [props]);
  return isClient ? (
    <React.Suspense fallback={skeleton}>
      <LazyTimeSeriesChartHost render={render} />
    </React.Suspense>
  ) : (
    skeleton
  );
}
