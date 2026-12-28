import {
  MessageScroller,
  MessageScrollerButton,
  MessageScrollerContent,
  MessageScrollerItem,
  MessageScrollerProvider,
  MessageScrollerViewport,
} from "@repo/ui/components/message-scroller";
import { render, screen } from "@testing-library/react";

const Chat = ({ direction }: { direction?: "start" | "end" }) => (
  <MessageScrollerProvider>
    <MessageScroller>
      <MessageScrollerViewport>
        <MessageScrollerContent>
          <MessageScrollerItem messageId="1">Hello</MessageScrollerItem>
          <MessageScrollerItem messageId="2">World</MessageScrollerItem>
        </MessageScrollerContent>
      </MessageScrollerViewport>
      <MessageScrollerButton direction={direction} />
    </MessageScroller>
  </MessageScrollerProvider>
);

describe("MessageScroller", () => {
  it("exposes the transcript as a focusable, named region with a live log", () => {
    render(<Chat />);

    const region = screen.getByRole("region");
    expect(region).toHaveAccessibleName();
    expect(region).toHaveAttribute("tabindex", "0");
    expect(screen.getByRole("log")).toHaveTextContent("HelloWorld");
  });

  it.each<[direction: "end" | "start", name: string]>([
    ["end", "Scroll to end"],
    ["start", "Scroll to start"],
  ])("keeps the %s button inactive when there is nothing to scroll", (direction, name) => {
    render(<Chat direction={direction} />);

    const button = screen.getByLabelText(name);
    expect(button).toHaveAttribute("data-direction", direction);
    expect(button).toHaveAttribute("data-active", "false");
    expect(button).toHaveAttribute("tabindex", "-1");
  });
});

describe("MessageScrollerButton label", () => {
  it("takes a localised accessible name", () => {
    render(
      <MessageScrollerProvider>
        <MessageScroller>
          <MessageScrollerButton label="Aller en bas" />
        </MessageScroller>
      </MessageScrollerProvider>,
    );

    expect(screen.getByRole("button", { name: "Aller en bas", hidden: true })).toBeInTheDocument();
  });
});
