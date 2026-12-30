import type { TodoOverview } from "@repo/contracts/admin";
import { AnalyticsPanel, type ChartFrameState, CHART_READY } from "@repo/ui/components/analytics-panel";
import type { TimeSeriesDefinition, TimeSeriesPoint } from "@repo/ui/components/time-series-chart";
import TimeSeriesChart from "@repo/ui/components/time-series-chart.client-only";
import { type JSX, useMemo } from "react";

const DAY_MS = 24 * 60 * 60 * 1000;
/** Room for the numbers beside the chart. */
const AXIS_WIDTH_PX = 28;

const SERIES: readonly TimeSeriesDefinition<"added">[] = [{ key: "added", label: "Added", color: "chart-1" }];
const EMPTY: ChartFrameState = { status: "empty", message: "There are no todos yet, so there is nothing to show." };

/** Both formats are in UTC, because that is how the API tells one day from the next. */
const SHORT_DAY = new Intl.DateTimeFormat("en", { day: "numeric", month: "short", timeZone: "UTC" });
const FULL_DAY = new Intl.DateTimeFormat("en", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

/** A day beneath the chart. */
function formatTick({ start }: TimeSeriesPoint<"added">): string {
  return SHORT_DAY.format(start);
}

/** A day in full, with its year. */
function formatDay({ start }: TimeSeriesPoint<"added">): string {
  return FULL_DAY.format(start);
}

/** Says which days the chart is about, with the year, which does not fit beneath it. */
function describeDays(days: TodoOverview["addedPerDay"]): string {
  const [first, last] = [days.at(0), days.at(-1)];
  if (first === undefined || last === undefined) return "By day, in UTC.";

  const from = FULL_DAY.format(first.day);
  const to = FULL_DAY.format(last.day);
  return `${from === to ? from : `${from} to ${to}`}, in UTC. Days without a new todo are left out.`;
}

/** How many todos were added on each day on which any were. The days between are left out, and the text says so. */
export function AddedPerDay({ days }: { readonly days: TodoOverview["addedPerDay"] }): JSX.Element {
  const points = useMemo(
    (): TimeSeriesPoint<"added">[] =>
      days.map(({ day, count }): TimeSeriesPoint<"added"> => ({
        start: day,
        end: day + DAY_MS,
        isPartial: false,
        values: { added: count },
      })),
    [days],
  );

  return (
    <AnalyticsPanel title="Added per day" description={describeDays(days)}>
      <TimeSeriesChart
        title="Todos added per day"
        points={points}
        series={SERIES}
        kind="bar"
        formatValue={String}
        formatAxisValue={String}
        formatBucketTick={formatTick}
        formatBucketLabel={formatDay}
        labels={{ period: "Day" }}
        axisWidth={AXIS_WIDTH_PX}
        state={days.length === 0 ? EMPTY : CHART_READY}
      />
    </AnalyticsPanel>
  );
}
