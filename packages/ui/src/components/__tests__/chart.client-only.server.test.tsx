import ChartContainerClientOnly from "@repo/ui/components/chart.client-only";
// @vitest-environment node
import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vite-plus/test";

const CONFIG = { claims: { label: "Claims", color: "var(--chart-1)" } };

describe("ChartContainerClientOnly on the server", () => {
  it("renders one bone at the container's size, never the chart", () => {
    const html = renderToString(
      <>
        <ChartContainerClientOnly config={CONFIG} className="aspect-auto h-[250px] w-full">
          <svg />
        </ChartContainerClientOnly>
      </>,
    );
    expect(html).toContain('data-slot="chart-skeleton"');
    expect(html).toContain('role="status"');
    expect(html).toContain("h-[250px]");
    expect(html).not.toContain('data-slot="chart"');
  });

  it("keeps the container's default aspect when the caller sizes nothing", () => {
    const html = renderToString(
      <>
        <ChartContainerClientOnly config={CONFIG}>
          <svg />
        </ChartContainerClientOnly>
      </>,
    );
    expect(html).toContain("aspect-video");
  });
});
