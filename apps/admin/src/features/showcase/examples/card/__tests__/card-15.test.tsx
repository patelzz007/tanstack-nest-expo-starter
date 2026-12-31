// @vitest-environment jsdom
import { render } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";

import { MetricDeltaBadge } from "@/features/showcase/examples/card/card-15";

import { UiKitTestProviders } from "../../../../../../test/showcase/providers";

function badge(container: HTMLElement): HTMLElement | null {
  return container.querySelector<HTMLElement>("[data-slot=badge]");
}

describe("MetricDeltaBadge", (): void => {
  it("shows growth in the success tone with an up arrow", (): void => {
    const { container } = render(<MetricDeltaBadge delta={12.5} />, { wrapper: UiKitTestProviders });

    expect(badge(container)?.textContent).toBe("12.5%");
    expect(container.querySelector(".lucide-arrow-up")).not.toBeNull();
    expect(container.querySelector(".lucide-arrow-down")).toBeNull();
  });

  it("shows a drop in the destructive tone with a down arrow and the figure unsigned", (): void => {
    const { container } = render(<MetricDeltaBadge delta={-3.2} />, { wrapper: UiKitTestProviders });

    expect(badge(container)?.textContent).toBe("3.2%");
    expect(container.querySelector(".lucide-arrow-down")).not.toBeNull();
    expect(container.querySelector(".lucide-arrow-up")).toBeNull();
  });
});
