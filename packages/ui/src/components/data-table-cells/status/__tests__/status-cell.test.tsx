import { DATA_TABLE_CELL_DENSITIES } from "@repo/ui/components/data-table-cells/shared/cell-types";
import { StatusCell, type StatusCellConfig } from "@repo/ui/components/data-table-cells/status/status-cell";
import { cleanup, render, screen } from "@testing-library/react";

import { accessibilityViolations } from "../../../../../test/axe";

interface Order {
  readonly id: string;
  readonly priority: "high" | "low";
}

const ORDER: Order = { id: "o1", priority: "high" };

const STATUSES: StatusCellConfig = {
  options: [
    { value: "paid", label: "Paid", tone: "success" },
    { value: "overdue", label: "Overdue", tone: "danger" },
    { value: "1", label: "Level one", tone: "info" },
  ],
};

afterEach(() => {
  cleanup();
});

describe("StatusCell", () => {
  it("shows each status's words in its tone", async () => {
    const { container } = render(
      <>
        <StatusCell row={ORDER} value="paid" config={STATUSES} />
        <StatusCell row={ORDER} value="overdue" config={STATUSES} />
        <StatusCell row={ORDER} value={1} config={STATUSES} />
      </>,
    );
    expect(screen.getByText("Paid").getAttribute("data-tone")).toBe("success");
    expect(screen.getByText("Paid").getAttribute("data-slot")).toBe("cell-status");
    expect(screen.getByText("Overdue").getAttribute("data-tone")).toBe("danger");
    expect(screen.getByText("Level one").getAttribute("data-status")).toBe("1");
    expect(await accessibilityViolations(container)).toEqual([]);
  });

  it("shows an unlisted value as itself, neutral, and never reads a prototype", () => {
    render(
      <>
        <StatusCell row={ORDER} value="archived" config={STATUSES} />
        <StatusCell row={ORDER} value="__proto__" config={STATUSES} />
      </>,
    );
    expect(screen.getByText("archived").getAttribute("data-tone")).toBe("neutral");
    expect(screen.getByText("__proto__").getAttribute("data-tone")).toBe("neutral");
  });

  it("names empty and unreadable values", () => {
    render(
      <>
        <StatusCell row={ORDER} value={undefined} config={STATUSES} />
        <StatusCell row={ORDER} value={5n} config={STATUSES} />
      </>,
    );
    expect(screen.getByText("No value")).toBeDefined();
    expect(screen.getByText("Invalid value")).toBeDefined();
  });

  it.each(DATA_TABLE_CELL_DENSITIES)("fits the %s density, right to left too", (density) => {
    render(
      <div dir="rtl">
        <StatusCell row={ORDER} value="paid" config={STATUSES} density={density} />
      </div>,
    );
    expect(screen.getByText("Paid").className).toContain(density === "compact" ? "h-4.5" : "h-5 ");
  });
});
