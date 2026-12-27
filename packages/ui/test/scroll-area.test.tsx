import { ScrollArea, ScrollBar } from "@repo/ui/components/scroll-area";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createRef } from "react";

describe("ScrollArea", () => {
  it("renders its content inside the scrollable viewport", () => {
    render(
      <ScrollArea title="area" className="h-40">
        <p>Row 1</p>
      </ScrollArea>,
    );

    const viewport = screen.getByText("Row 1").closest('[data-slot="scroll-area-viewport"]');
    expect(screen.getByTitle("area")).toContainElement(screen.getByText("Row 1"));
    expect(screen.getByTitle("area")).toHaveClass("relative", "h-40");
    expect(viewport).not.toBeNull();
  });

  it("keeps interactive content usable", async () => {
    const onClick = vi.fn();
    render(
      <ScrollArea>
        <button type="button" onClick={onClick}>
          Load more
        </button>
      </ScrollArea>,
    );

    await userEvent.click(screen.getByRole("button", { name: "Load more" }));

    expect(onClick).toHaveBeenCalledTimes(1);
  });
});

describe("ScrollArea refs and states", () => {
  it("forwards its ref, takes a horizontal bar and dims while loading", () => {
    const area = createRef<HTMLDivElement>();
    const bar = createRef<HTMLDivElement>();
    render(
      <ScrollArea ref={area} size="sm" state="loading">
        <ScrollBar ref={bar} orientation="horizontal" keepMounted />
      </ScrollArea>,
    );

    expect(area.current).toHaveClass("text-sm", "opacity-60");
    expect(bar.current).toHaveAttribute("data-orientation", "horizontal");
  });
});
