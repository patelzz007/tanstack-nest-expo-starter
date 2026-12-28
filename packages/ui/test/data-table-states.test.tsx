import { EmptyState, ErrorState } from "@repo/ui/internal/data-table/states";
import { DEFAULT_DATA_TABLE_LABELS } from "@repo/ui/lib/table/labels";
import { render, screen } from "@testing-library/react";

describe("DataTable states", () => {
  it("reports a failed load without a retry button when nothing can retry", () => {
    render(<ErrorState message="Could not load" labels={DEFAULT_DATA_TABLE_LABELS} onRetry={undefined} />);

    expect(screen.getByRole("alert")).toHaveTextContent("Could not load");
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("draws the caller's icon in place of its own when there is nothing to show", () => {
    render(
      <EmptyState emptyState={{ icon: <span data-testid="mine" />, title: "Nothing yet" }} labels={DEFAULT_DATA_TABLE_LABELS} />,
    );

    expect(screen.getByTestId("mine")).toBeInTheDocument();
    expect(screen.getByText("Nothing yet")).toBeInTheDocument();
  });

  it("says its own words when the caller gives none", () => {
    render(<EmptyState emptyState={undefined} labels={DEFAULT_DATA_TABLE_LABELS} />);

    expect(screen.getByText(DEFAULT_DATA_TABLE_LABELS.noDataTitle)).toBeInTheDocument();
    expect(screen.getByText(DEFAULT_DATA_TABLE_LABELS.noDataDescription)).toBeInTheDocument();
  });
});
