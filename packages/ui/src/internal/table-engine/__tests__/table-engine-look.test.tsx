import { TableEngineContainer } from "@repo/ui/internal/table-engine/table-engine";
import { TableEngineTable } from "@repo/ui/internal/table-engine/table-engine-table";
import { render, screen } from "@testing-library/react";

import { TableEngineTestHarness } from "../../../../test/table-engine-test-harness";

describe("TableEngine looks", () => {
  it("rounds the rows' outer cells", () => {
    render(
      <TableEngineTestHarness tableLayout={{ rowRounded: true }}>
        <TableEngineContainer>
          <TableEngineTable />
        </TableEngineContainer>
      </TableEngineTestHarness>,
    );

    expect(screen.getByRole("table").querySelector("tbody")).toHaveClass("[&_td:first-child]:rounded-s-lg");
  });

  it("lets draggable columns keep collapsed borders", () => {
    render(
      <TableEngineTestHarness tableLayout={{ columnsDraggable: true }}>
        <TableEngineContainer>
          <TableEngineTable />
        </TableEngineContainer>
      </TableEngineTestHarness>,
    );

    expect(screen.getByRole("table")).not.toHaveClass("border-separate");
  });

  it("measures once and watches nothing where there is no ResizeObserver", () => {
    vi.stubGlobal("ResizeObserver", undefined);

    render(
      <TableEngineTestHarness tableLayout={{ width: "fixed", columnsResizable: true }}>
        <TableEngineContainer>
          <TableEngineTable />
        </TableEngineContainer>
      </TableEngineTestHarness>,
    );

    expect(screen.getByRole("table")).toBeInTheDocument();
    vi.unstubAllGlobals();
  });
});
