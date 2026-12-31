import ChartContainerClientOnly from "@repo/ui/components/chart.client-only";
import { cleanup, render, waitFor } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it } from "vite-plus/test";

// The chart container is a `React.lazy` chunk. Its first load is Vite transforming that module tree on demand,
// which takes far longer on a busy machine than the 1 s an async query waits. Load it once up front so
// every render's lazy import resolves from the module cache and no assertion depends on machine speed.
beforeAll(async (): Promise<void> => {
  await import("@repo/ui/components/chart");
});

const CONFIG = { claims: { label: "Claims", color: "var(--chart-1)" } };

afterEach(() => {
  cleanup();
});

describe("ChartContainerClientOnly in the browser", () => {
  it("replaces the bone with the chart container, classes passed through", async () => {
    const { container } = render(
      <ChartContainerClientOnly config={CONFIG} className="h-[250px]">
        <svg />
      </ChartContainerClientOnly>,
    );
    await waitFor(() => {
      expect(container.querySelector('[data-slot="chart"]')).not.toBeNull();
    });
    expect(container.querySelector('[data-slot="chart"]')?.className).toContain("h-[250px]");
    expect(container.querySelector('[data-slot="chart-skeleton"]')).toBeNull();
  });
});
