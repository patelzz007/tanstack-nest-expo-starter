// The entrance of a part the reader made appear (#51 polish; rule 48): it fades in when it mounts on the client, and is
// drawn still when it came with the server's page, so hydration never animates.
import { render, screen } from "@testing-library/react";
import type * as React from "react";
import { describe, expect, it } from "vite-plus/test";

import { renderOnServerThenHydrate } from "../../../../../test/server-render";
import { DataTableFilterChips } from "../../filter-builder/data-table-filter-chips";
import { ENTRANCE_DROP, ENTRANCE_POP, useEntrance } from "../use-entrance";

/** Shows the class the hook gives. */
function Probe(): React.JSX.Element {
  return <span data-testid="probe" className={useEntrance(ENTRANCE_POP)} />;
}

describe("useEntrance", () => {
  it("plays the entrance of a part that mounts on the client", () => {
    render(<Probe />);
    expect(screen.getByTestId("probe")).toHaveClass("motion-safe:animate-in", "motion-safe:zoom-in-95");
  });

  it("draws still a part that came with the server's page, and stays still once hydrated", () => {
    const report = renderOnServerThenHydrate(<Probe />);
    expect(report.recoverableErrors).toBe(0);
    expect(report.container.querySelector("[data-testid=probe]")?.getAttribute("class")).toBe("");
    report.unmount();
  });

  it("guards every entrance behind motion-safe, so reduced motion never plays one", () => {
    for (const entrance of [ENTRANCE_POP, ENTRANCE_DROP]) {
      for (const token of entrance.split(" ")) expect(token.startsWith("motion-safe:")).toBe(true);
    }
  });

  it("fades in a filter chip as it is added", () => {
    const props = {
      fields: [],
      filter: null,
      locale: "en-MY",
      timeZone: "Asia/Kuala_Lumpur",
      onSearchChange: (): void => undefined,
      onFilterChange: (): void => undefined,
    };
    const { rerender } = render(<DataTableFilterChips {...props} search="" />);
    rerender(<DataTableFilterChips {...props} search="chen" />);
    expect(document.querySelector("[data-slot=filter-chip]")).toHaveClass("motion-safe:animate-in");
  });
});
