import { Progress, ProgressLabel, ProgressValue } from "@repo/ui/components/progress";
import { render, screen } from "@testing-library/react";

const Upload = ({ value }: { value: number | null }) => (
  <Progress value={value}>
    <ProgressLabel>Uploading</ProgressLabel>
    <ProgressValue />
  </Progress>
);

describe("Progress", () => {
  it("exposes its label and value", () => {
    render(<Upload value={40} />);

    const bar = screen.getByRole("progressbar", { name: "Uploading" });
    expect(bar).toHaveAttribute("aria-valuenow", "40");
    expect(bar).toHaveAttribute("aria-valuemax", "100");
    expect(screen.getByText("40%")).toBeInTheDocument();
  });

  it("follows value updates", () => {
    const { rerender } = render(<Upload value={40} />);

    rerender(<Upload value={100} />);

    expect(screen.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "100");
    expect(screen.getByRole("progressbar")).toHaveAttribute("data-complete");
  });

  it("reports no current value when indeterminate", () => {
    render(<Upload value={null} />);

    expect(screen.getByRole("progressbar")).not.toHaveAttribute("aria-valuenow");
    expect(screen.getByRole("progressbar")).toHaveAttribute("data-indeterminate");
  });
});
