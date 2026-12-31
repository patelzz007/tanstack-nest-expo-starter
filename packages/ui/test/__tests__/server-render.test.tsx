// The server-render helper reports a clean hydration as clean and a mismatch as a mismatch.
import type * as React from "react";

import { renderOnServerThenHydrate } from "../server-render";

/** A source that answers a new number each time it is read. */
interface Counter {
  readonly next: number;
}

/** Counts its own reads, so the server's render and the client's first render never read the same number. */
function createCounter(): Counter {
  let reads = 0;
  return {
    get next(): number {
      reads += 1;
      return reads;
    },
  };
}

/** Renders the counter's next number. */
function EveryRenderDiffers({ counter }: { readonly counter: Counter }): React.JSX.Element {
  return <span>{counter.next}</span>;
}

describe("renderOnServerThenHydrate", () => {
  it("hydrates a stable tree with no errors, then unmounts it", () => {
    const report = renderOnServerThenHydrate(<span data-testid="stable">Same everywhere</span>);
    expect(report.html).toBe('<span data-testid="stable">Same everywhere</span>');
    expect(report.recoverableErrors).toBe(0);
    expect(report.consoleErrors).toBe(0);
    expect(report.container.textContent).toBe("Same everywhere");
    expect(document.body.contains(report.container)).toBe(true);
    report.unmount();
    expect(document.body.contains(report.container)).toBe(false);
  });

  it("counts a hydration mismatch", () => {
    const report = renderOnServerThenHydrate(<EveryRenderDiffers counter={createCounter()} />);
    expect(report.recoverableErrors + report.consoleErrors).toBeGreaterThan(0);
    report.unmount();
  });
});
