import { BadgeCell } from "@repo/ui/components/data-table-cells/badge/badge-cell";
import { cleanup, render, screen } from "@testing-library/react";

import { accessibilityViolations } from "../../../../../test/axe";

interface Order {
  readonly id: string;
  readonly priority: "high" | "low";
}

const ORDER: Order = { id: "o1", priority: "high" };

afterEach(() => {
  cleanup();
});

describe("BadgeCell", () => {
  it("shows the words in the column's or the row's variant", async () => {
    const { container } = render(
      <>
        <BadgeCell row={ORDER} value="Wholesale" config={{ variant: "blue" }} />
        <BadgeCell
          row={ORDER}
          value="x"
          config={{ variantFor: (row) => (row.priority === "high" ? "red" : "green"), labelFor: (row) => row.priority }}
        />
        <BadgeCell row={ORDER} value={3} config={{}} density="compact" />
      </>,
    );
    expect(screen.getByText("Wholesale").className).toContain("bg-tone-blue-soft");
    expect(screen.getByText("high").className).toContain("bg-tone-red-soft");
    expect(screen.getByText("3").className).toContain("bg-secondary");
    expect(await accessibilityViolations(container)).toEqual([]);
  });

  it("names empty and unreadable values", () => {
    render(
      <>
        <BadgeCell row={ORDER} value={null} config={{}} />
        <BadgeCell row={ORDER} value={9n} config={{}} />
      </>,
    );
    expect(screen.getByText("No value")).toBeDefined();
    expect(screen.getByText("Invalid value")).toBeDefined();
  });
});
