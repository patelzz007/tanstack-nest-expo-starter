"use client";

// The chart panel of the analytics feature: a toggle, and when open, a bar chart of the top-level groups' totals of
// one measure. The chart's module (and Recharts with it) is a lazy chunk, fetched the first time the panel opens on
// the client; the server and the hydrating render draw a bone of the chart's size. Beside the chart, a list gives
// every bar's exact total in words, so the figures do not depend on seeing the chart.

import { Button } from "@repo/ui/components/button";
import { Skeleton } from "@repo/ui/components/skeleton";
import { useIsClient } from "@repo/ui/hooks/use-is-client";
import type { AnalyticsLabels } from "@repo/ui/internal/data-grid/features/analytics-panels/analytics";
import { BarChart3 } from "lucide-react";
import * as React from "react";

import type { GroupChartPoint } from "./group-chart";

const LazyGroupChart = React.lazy(async () => import("./group-chart"));

/** The props of {@link DataTableChartPanel}. */
export interface DataTableChartPanelProps {
  readonly points: readonly GroupChartPoint[];
  readonly title: string;
  readonly measure: string;
  /** Why there is nothing to chart, or `null` when there is. */
  readonly emptyReason: string | null;
  readonly initiallyOpen: boolean;
  readonly labels: AnalyticsLabels;
}

/** The chart panel: its toggle, and the chart or why there is none. */
export function DataTableChartPanel(props: DataTableChartPanelProps): React.JSX.Element {
  const { points, title, measure, emptyReason, labels } = props;
  const [open, setOpen] = React.useState(props.initiallyOpen);
  const isClient = useIsClient();
  const panelId = React.useId();
  const bone = <Skeleton data-slot="data-table-chart-skeleton" className="h-64 w-full" />;
  return (
    <div data-slot="data-table-chart-panel" className="flex flex-col gap-2">
      <div>
        <Button
          variant="outline"
          size="sm"
          aria-expanded={open}
          aria-controls={panelId}
          onClick={() => setOpen((previous) => !previous)}
        >
          <BarChart3 aria-hidden="true" />
          {open ? labels.hideChart : labels.showChart}
        </Button>
      </div>
      <section id={panelId} hidden={!open} aria-label={title} className="rounded-md border p-3">
        {!open ? null : emptyReason === null ? (
          <>
            <h3 className="mb-2 text-sm font-medium">{title}</h3>
            {isClient ? (
              <React.Suspense fallback={bone}>
                <LazyGroupChart points={points} title={title} measure={measure} />
              </React.Suspense>
            ) : (
              bone
            )}
            <ul className="sr-only" data-slot="data-table-chart-figures">
              {points.map((point) => (
                <li key={point.key}>{`${point.name}: ${point.text}`}</li>
              ))}
            </ul>
          </>
        ) : (
          <p className="text-sm text-muted-foreground">{emptyReason}</p>
        )}
      </section>
    </div>
  );
}
