import { ScrollArea } from "@repo/ui/components/scroll-area";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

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
