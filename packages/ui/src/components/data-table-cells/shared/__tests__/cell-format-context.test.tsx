import {
  DataTableCellFormatProvider,
  useDataTableCellFormat,
} from "@repo/ui/components/data-table-cells/shared/cell-format-context";
import type { DataTableCellDensity } from "@repo/ui/components/data-table-cells/shared/cell-types";
import { act, cleanup, render, screen } from "@testing-library/react";
import * as React from "react";
import { hydrateRoot, type Root } from "react-dom/client";
import { renderToString } from "react-dom/server";

/** Makes the runtime report `timeZone` as its own zone, as a viewer's browser would. */
function viewerIn(timeZone: string): void {
  const real = new Intl.DateTimeFormat().resolvedOptions();
  vi.spyOn(Intl.DateTimeFormat.prototype, "resolvedOptions").mockReturnValue({ ...real, timeZone });
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

/** Shows what a cell would read. */
function FormatProbe({ density }: { readonly density?: DataTableCellDensity }): React.JSX.Element {
  const format = useDataTableCellFormat(density);
  return (
    <span data-testid="probe">
      {`${format.region.locale} ${format.region.timeZone} ${format.region.source} ${format.density}`}
    </span>
  );
}

describe("the cells' format", () => {
  it("uses the platform zone on the server, where no viewer is known", () => {
    viewerIn("America/New_York");
    const html = renderToString(
      <DataTableCellFormatProvider locale="en-US">
        <FormatProbe />
      </DataTableCellFormatProvider>,
    );
    expect(html).toContain("en-US Asia/Kuala_Lumpur platform default");
  });

  it("hydrates the server's text without a mismatch, then shows the viewer's own zone", () => {
    viewerIn("America/New_York");
    const tree = (
      <DataTableCellFormatProvider locale="en-US">
        <FormatProbe />
      </DataTableCellFormatProvider>
    );
    const container = document.createElement("div");
    container.innerHTML = renderToString(tree);
    document.body.append(container);
    const onRecoverableError = vi.fn();
    const consoleError = vi.spyOn(console, "error");
    let root: Root | undefined;
    act(() => {
      root = hydrateRoot(container, tree, { onRecoverableError });
    });
    expect(onRecoverableError).not.toHaveBeenCalled();
    expect(consoleError).not.toHaveBeenCalled();
    expect(container.textContent).toBe("en-US America/New_York viewer default");
    act(() => {
      root?.unmount();
    });
    container.remove();
  });

  it("uses the consumer's zone and density when named", () => {
    viewerIn("America/New_York");
    render(
      <DataTableCellFormatProvider locale="en-MY" timeZone="Europe/London" density="compact">
        <FormatProbe />
        <FormatProbe density="compact" />
        <FormatProbe density="spacious" />
      </DataTableCellFormatProvider>,
    );
    const probes = screen.getAllByTestId("probe").map((probe) => probe.textContent);
    expect(probes).toEqual([
      "en-MY Europe/London consumer compact",
      "en-MY Europe/London consumer compact",
      "en-MY Europe/London consumer spacious",
    ]);
  });

  it("falls back to the platform locale, the viewer's zone and the default density without a provider", () => {
    viewerIn("Asia/Tokyo");
    render(<FormatProbe />);
    expect(screen.getByTestId("probe").textContent).toBe("en-MY Asia/Tokyo viewer default");
  });
});
