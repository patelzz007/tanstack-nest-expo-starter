import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from "@repo/ui/components/resizable";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createRef } from "react";

const Split = ({ orientation, withHandle }: { orientation: "horizontal" | "vertical"; withHandle?: boolean }) => (
  <ResizablePanelGroup orientation={orientation}>
    <ResizablePanel defaultSize="50%">Left</ResizablePanel>
    <ResizableHandle withHandle={withHandle} aria-label="Resize" />
    <ResizablePanel defaultSize="50%">Right</ResizablePanel>
  </ResizablePanelGroup>
);

describe("Resizable", () => {
  it("puts a vertical separator between side-by-side panels", () => {
    render(<Split orientation="horizontal" />);

    expect(screen.getByRole("separator", { name: "Resize" })).toHaveAttribute("aria-orientation", "vertical");
    expect(screen.getByText("Left")).toBeInTheDocument();
    expect(screen.getByText("Right")).toBeInTheDocument();
  });

  it("puts a horizontal separator between stacked panels", () => {
    render(<Split orientation="vertical" />);

    expect(screen.getByRole("separator")).toHaveAttribute("aria-orientation", "horizontal");
  });

  it("lets keyboard users reach the handle", async () => {
    render(<Split orientation="horizontal" />);

    await userEvent.tab();

    expect(screen.getByRole("separator")).toHaveFocus();
  });

  it("draws a grip only when asked", () => {
    const { rerender } = render(<Split orientation="horizontal" />);
    expect(screen.getByRole("separator")).toBeEmptyDOMElement();

    rerender(<Split orientation="horizontal" withHandle />);

    expect(screen.getByRole("separator")).not.toBeEmptyDOMElement();
  });
});

describe("Resizable refs", () => {
  it("forwards the group, panel and handle refs to their elements", () => {
    const group = createRef<HTMLDivElement>();
    const panel = createRef<HTMLDivElement>();
    const handle = createRef<HTMLDivElement>();
    render(
      <ResizablePanelGroup ref={group}>
        <ResizablePanel ref={panel}>Left</ResizablePanel>
        <ResizableHandle ref={handle} />
        <ResizablePanel>Right</ResizablePanel>
      </ResizablePanelGroup>,
    );

    expect(group.current).toHaveAttribute("data-slot", "resizable-panel-group");
    expect(panel.current).toHaveTextContent("Left");
    expect(handle.current).toHaveAttribute("data-slot", "resizable-handle");
  });
});
