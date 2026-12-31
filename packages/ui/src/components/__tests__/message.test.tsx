import { Message, MessageAvatar, MessageContent, MessageFooter, MessageGroup, MessageHeader } from "@repo/ui/components/message";
import { render, screen } from "@testing-library/react";

describe("Message", () => {
  it("aligns to the start unless told otherwise", () => {
    render(<Message title="m">hi</Message>);

    expect(screen.getByTitle("m")).toHaveAttribute("data-align", "start");
  });

  it("marks outgoing messages as end aligned", () => {
    render(
      <Message title="m" align="end">
        hi
      </Message>,
    );

    expect(screen.getByTitle("m")).toHaveAttribute("data-align", "end");
  });

  it("keeps avatar, header, body and footer in reading order", () => {
    render(
      <MessageGroup title="thread">
        <Message>
          <MessageAvatar>AB</MessageAvatar>
          <MessageContent>
            <MessageHeader>Ada</MessageHeader>
            <p>Hello</p>
            <MessageFooter>Read</MessageFooter>
          </MessageContent>
        </Message>
      </MessageGroup>,
    );

    expect(screen.getByTitle("thread")).toHaveTextContent(/^ABAdaHelloRead$/);
  });
});

describe("MessageGroup variants", () => {
  it("tightens and dims on request", () => {
    render(
      <MessageGroup size="sm" state="loading">
        turns
      </MessageGroup>,
    );

    expect(screen.getByText("turns")).toHaveClass("gap-1.5", "opacity-60");
  });
});
