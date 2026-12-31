import { render, screen } from "@testing-library/react";
import type { ReactElement } from "react";
import { renderToString } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";

import { FeaturePreview } from "../../src/features/showcase/components/feature-preview";
import { useSampleNow } from "../../src/features/showcase/examples/sample-clock";

/** An example that reads the clock, as the dated ones do. */
function Dated(): ReactElement {
  return <p>moment {useSampleNow()}</p>;
}

const preview = <FeaturePreview name="dated" render={(): ReactElement => <Dated />} />;

/** An observer that never sees anything, so that a preview stays away from the viewport. */
class Unseen {
  public observe(): void {}
  public disconnect(): void {}
}

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("FeaturePreview on the server", () => {
  it("writes the example into the HTML, with the server's current time", () => {
    vi.stubEnv("SSR", true);
    vi.useFakeTimers();
    vi.setSystemTime(1_000);
    expect(renderToString(preview)).toContain("moment <!-- -->1000");

    vi.setSystemTime(2_000);
    expect(renderToString(preview)).toContain("moment <!-- -->2000");
  });
});

describe("FeaturePreview in the browser", () => {
  it("does not run an example that is away from the viewport", () => {
    vi.stubGlobal("IntersectionObserver", Unseen);

    const { container } = render(preview);

    expect(screen.queryByText(/moment/)).toBeNull();
    expect(container.querySelector('[data-slot="preview-snapshot"]')?.childElementCount).toBe(0);
  });
});
