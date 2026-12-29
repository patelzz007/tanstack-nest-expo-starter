import type { TimeSeriesDefinition, TimeSeriesPoint } from "@repo/ui/components/time-series-chart";
import TimeSeriesChartClientOnly from "@repo/ui/components/time-series-chart.client-only";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vite-plus/test";

// The time-series chart is a `React.lazy` chunk. Its first load is Vite transforming that module tree on demand,
// which takes far longer on a busy machine than the 1 s an async query waits. Load it once up front so
// every render's lazy import resolves from the module cache and no assertion depends on machine speed.
beforeAll(async (): Promise<void> => {
  await import("@repo/ui/components/time-series-chart");
});

type Key = "claims";

const SERIES: readonly TimeSeriesDefinition<Key>[] = [{ key: "claims", label: "Claims", color: "chart-1" }];
const POINTS: readonly TimeSeriesPoint<Key>[] = [{ start: 0, end: 1, isPartial: false, values: { claims: 1 } }];

function format(value: number): string {
  return String(value);
}
function formatPoint(point: TimeSeriesPoint<Key>): string {
  return `bucket-${String(point.start)}`;
}

beforeEach((): void => {
  // jsdom has no matchMedia; the chart reads prefers-reduced-motion through it.
  vi.stubGlobal(
    "matchMedia",
    (query: string): Pick<MediaQueryList, "matches" | "media" | "addEventListener" | "removeEventListener"> => ({
      matches: true,
      media: query,
      addEventListener: (): void => undefined,
      removeEventListener: (): void => undefined,
    }),
  );
});

afterEach((): void => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("TimeSeriesChartClientOnly in the browser", () => {
  it("replaces the skeleton with the chart, props passed through", async () => {
    render(
      <TimeSeriesChartClientOnly
        title="Claims over time"
        points={POINTS}
        series={SERIES}
        kind="bar"
        height="sm"
        formatValue={format}
        formatAxisValue={format}
        formatBucketTick={formatPoint}
        formatBucketLabel={formatPoint}
      />,
    );
    expect(await screen.findByRole("figure", { name: "Claims over time" })).toBeTruthy();
    expect(screen.queryByRole("status")).toBeNull();
    expect(document.querySelector('[data-slot="chart"]')?.className).toContain("h-40");
  });
});
