import {
  Trace,
  TraceCollapsible,
  TraceCollapsibleContent,
  TraceCollapsibleTrigger,
  TraceDescription,
  TraceIcon,
  TraceLine,
  TraceTitle,
} from "@repo/ui/components/trace";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

const Step = () => (
  <TraceLine status="error" title="step">
    <TraceIcon>!</TraceIcon>
    <TraceTitle>Run tests</TraceTitle>
    <TraceDescription>2s</TraceDescription>
  </TraceLine>
);

describe("Trace", () => {
  it("exposes a line status and hides decorative icons", () => {
    render(
      <Trace>
        <Step />
      </Trace>,
    );

    expect(screen.getByTitle("step")).toHaveAttribute("data-status", "error");
    expect(screen.getByTitle("step")).toHaveTextContent("Run tests2s");
    expect(screen.getByText("!")).toHaveAttribute("aria-hidden", "true");
  });

  it("expands and collapses its details", async () => {
    render(
      <TraceCollapsible>
        <TraceCollapsibleTrigger>Details</TraceCollapsibleTrigger>
        <TraceCollapsibleContent>Exit code 1</TraceCollapsibleContent>
      </TraceCollapsible>,
    );
    const trigger = screen.getByRole("button", { name: "Details" });
    expect(screen.queryByText("Exit code 1")).not.toBeInTheDocument();

    await userEvent.click(trigger);
    expect(trigger).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByText("Exit code 1")).toBeInTheDocument();

    await userEvent.keyboard("{Enter}");
    expect(trigger).toHaveAttribute("aria-expanded", "false");
    await waitFor(() => expect(screen.queryByText("Exit code 1")).not.toBeInTheDocument());
  });

  it("stays as its owner says when controlled", async () => {
    const onOpenChange = vi.fn();
    render(
      <TraceCollapsible open={false} onOpenChange={(open) => onOpenChange(open)}>
        <TraceCollapsibleTrigger>Details</TraceCollapsibleTrigger>
        <TraceCollapsibleContent>Exit code 1</TraceCollapsibleContent>
      </TraceCollapsible>,
    );

    await userEvent.click(screen.getByRole("button"));

    expect(onOpenChange).toHaveBeenCalledWith(true);
    expect(screen.getByRole("button")).toHaveAttribute("aria-expanded", "false");
  });
});
