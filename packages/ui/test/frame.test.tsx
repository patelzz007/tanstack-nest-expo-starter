import { Frame, FrameDescription, FrameFooter, FrameHeader, FramePanel, FrameTitle } from "@repo/ui/components/frame";
import { render, screen } from "@testing-library/react";
import { createRef } from "react";

describe("Frame", () => {
  it("composes header, panel and footer with their slots and semantic elements", () => {
    const { container } = render(
      <Frame>
        <FramePanel>
          <FrameHeader>
            <FrameTitle>Billing</FrameTitle>
            <FrameDescription>Manage your plan</FrameDescription>
          </FrameHeader>
          <FrameFooter>Updated today</FrameFooter>
        </FramePanel>
      </Frame>,
    );

    expect(screen.getByText("Billing")).toHaveAttribute("data-slot", "frame-panel-title");
    expect(screen.getByText("Manage your plan")).toHaveAttribute("data-slot", "frame-panel-description");
    expect(container.querySelector("header")).toHaveTextContent("BillingManage your plan");
    expect(container.querySelector("footer")).toHaveTextContent("Updated today");
    expect(container.querySelector('[data-slot="frame-panel"]')).toContainElement(screen.getByText("Billing"));
  });

  it("exposes spacing to panels and forwards native props", () => {
    render(
      <Frame spacing="sm" id="f" aria-label="Plan">
        <FramePanel>x</FramePanel>
      </Frame>,
    );

    expect(screen.getByLabelText("Plan")).toHaveAttribute("data-spacing", "sm");
    expect(screen.getByLabelText("Plan")).toHaveAttribute("id", "f");
  });

  it("grows a panel unless it is told to fit its content", () => {
    render(
      <Frame>
        <FramePanel>grows</FramePanel>
        <FramePanel fit>fits</FramePanel>
      </Frame>,
    );

    expect(screen.getByText("grows")).toHaveClass("grow");
    expect(screen.getByText("fits")).not.toHaveClass("grow");
  });
});

describe("Frame variants and refs", () => {
  it("applies its variant, spacing, stacked and dense variants", () => {
    const ref = createRef<HTMLDivElement>();
    render(<Frame ref={ref} variant="inverse" spacing="sm" stacked dense />);

    expect(ref.current).toHaveAttribute("data-spacing", "sm");
    expect(ref.current).toHaveClass("bg-background", "p-0", "[--frame-panel-py-base:--spacing(3.5)]");
  });

  it("forwards every part's ref and merges className", () => {
    const panelRef = createRef<HTMLDivElement>();
    const headerRef = createRef<HTMLElement>();
    const titleRef = createRef<HTMLDivElement>();
    const descriptionRef = createRef<HTMLDivElement>();
    const footerRef = createRef<HTMLElement>();
    render(
      <Frame>
        <FrameHeader ref={headerRef} className="gap-2">
          <FrameTitle ref={titleRef}>Title</FrameTitle>
          <FrameDescription ref={descriptionRef}>Description</FrameDescription>
        </FrameHeader>
        <FramePanel ref={panelRef} className="bg-muted">
          Body
        </FramePanel>
        <FrameFooter ref={footerRef}>Footer</FrameFooter>
      </Frame>,
    );

    expect(panelRef.current).toHaveClass("bg-muted");
    expect(headerRef.current).toHaveClass("gap-2");
    expect(titleRef.current).toHaveTextContent("Title");
    expect(descriptionRef.current).toHaveTextContent("Description");
    expect(footerRef.current?.tagName).toBe("FOOTER");
  });
});
