import { RatingCell } from "@repo/ui/components/data-table-cells/rating/rating-cell";
import { DATA_TABLE_CELL_DENSITIES } from "@repo/ui/components/data-table-cells/shared/cell-types";
import { cleanup, render, screen } from "@testing-library/react";

import { accessibilityViolations } from "../../../../../test/axe";

const ROW = { id: "r1" };

afterEach(() => {
  cleanup();
});

describe("RatingCell", () => {
  it("draws read-only stars named by the rating, clamped to the scale", async () => {
    const { container } = render(
      <>
        <RatingCell row={ROW} value={3.5} config={{}} />
        <RatingCell row={ROW} value={12} config={{ max: 10 }} />
        <RatingCell row={ROW} value={-1} config={{}} />
      </>,
    );
    expect(screen.getByRole("img", { name: "Rated 3.5 out of 5" })).toBeDefined();
    expect(screen.getByRole("img", { name: "Rated 10.0 out of 10" })).toBeDefined();
    expect(screen.getByRole("img", { name: "Rated 0.0 out of 5" })).toBeDefined();
    expect(await accessibilityViolations(container)).toEqual([]);
  });

  it("writes the numeric variant in the locale", () => {
    render(<RatingCell row={ROW} value={4.25} config={{ variant: "numeric" }} />);
    expect(screen.getByText("4.3 / 5").className).toContain("tabular-nums");
  });

  it("names empty and unreadable values", () => {
    render(
      <>
        <RatingCell row={ROW} value={null} config={{}} />
        <RatingCell row={ROW} value="five" config={{}} />
      </>,
    );
    expect(screen.getByText("No value")).toBeDefined();
    expect(screen.getByText("Invalid value")).toBeDefined();
  });

  it.each(DATA_TABLE_CELL_DENSITIES)("fits the %s density, right to left too", (density) => {
    const { container } = render(
      <div dir="rtl">
        <RatingCell row={ROW} value={2} config={{}} density={density} />
      </div>,
    );
    expect(container.querySelector('[data-slot="cell-rating"]')).not.toBeNull();
  });
});
