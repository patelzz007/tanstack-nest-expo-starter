import { Bubble, BubbleContent, BubbleGroup, BubbleReactions } from "@repo/ui/components/bubble";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

describe("Bubble", () => {
  it("defaults to a start-aligned default variant and honours overrides", () => {
    render(
      <BubbleGroup>
        <Bubble data-testid="in">Hi</Bubble>
        <Bubble data-testid="out" align="end" variant="destructive">
          Failed to send
        </Bubble>
      </BubbleGroup>,
    );

    expect(screen.getByTestId("in")).toHaveAttribute("data-align", "start");
    expect(screen.getByTestId("in")).toHaveAttribute("data-variant", "default");
    expect(screen.getByTestId("out")).toHaveAttribute("data-align", "end");
    expect(screen.getByTestId("out")).toHaveAttribute("data-variant", "destructive");
  });

  it("can make the content a clickable button", async () => {
    const onClick = vi.fn();
    render(
      <Bubble>
        <BubbleContent render={<button type="button" />} onClick={onClick}>
          Retry
        </BubbleContent>
      </Bubble>,
    );

    await userEvent.click(screen.getByRole("button", { name: "Retry" }));

    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it("positions reactions by side and align", () => {
    render(
      <>
        <BubbleReactions data-testid="default">👍</BubbleReactions>
        <BubbleReactions data-testid="custom" side="top" align="start">
          🎉
        </BubbleReactions>
      </>,
    );

    expect(screen.getByTestId("default")).toHaveAttribute("data-side", "bottom");
    expect(screen.getByTestId("default")).toHaveAttribute("data-align", "end");
    expect(screen.getByTestId("custom")).toHaveClass("top-0", "start-3");
  });
});
