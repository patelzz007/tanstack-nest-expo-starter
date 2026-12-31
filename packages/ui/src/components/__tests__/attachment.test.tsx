import {
  Attachment,
  AttachmentAction,
  AttachmentActions,
  AttachmentContent,
  AttachmentTitle,
  AttachmentTrigger,
} from "@repo/ui/components/attachment";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

describe("Attachment", () => {
  it("reflects state, size and orientation, with defaults", () => {
    render(
      <>
        <Attachment data-testid="a" />
        <Attachment data-testid="b" state="error" size="xs" orientation="vertical" />
      </>,
    );

    expect(screen.getByTestId("a")).toHaveAttribute("data-state", "done");
    expect(screen.getByTestId("a")).toHaveAttribute("data-orientation", "horizontal");
    expect(screen.getByTestId("b")).toHaveAttribute("data-state", "error");
    expect(screen.getByTestId("b")).toHaveAttribute("data-size", "xs");
    expect(screen.getByTestId("b")).toHaveClass("flex-col");
  });

  it("opens via a full-card button and removes via a separate action", async () => {
    const onOpen = vi.fn();
    const onRemove = vi.fn();
    render(
      <Attachment>
        <AttachmentContent>
          <AttachmentTitle>report.pdf</AttachmentTitle>
        </AttachmentContent>
        <AttachmentActions>
          <AttachmentAction aria-label="Remove" onClick={onRemove} />
        </AttachmentActions>
        <AttachmentTrigger aria-label="Open report.pdf" onClick={onOpen} />
      </Attachment>,
    );
    const trigger = screen.getByRole("button", { name: "Open report.pdf" });
    expect(trigger).toHaveAttribute("type", "button");

    await userEvent.click(screen.getByRole("button", { name: "Remove" }));
    expect(onRemove).toHaveBeenCalledTimes(1);
    expect(onOpen).not.toHaveBeenCalled();

    await userEvent.click(trigger);
    expect(onOpen).toHaveBeenCalledTimes(1);
  });

  it("can render the trigger as a link without a button type", () => {
    render(
      <AttachmentTrigger render={<a href="/file" />} aria-label="Download">
        {null}
      </AttachmentTrigger>,
    );

    const link = screen.getByRole("link", { name: "Download" });
    expect(link).toHaveAttribute("href", "/file");
    expect(link).not.toHaveAttribute("type");
  });
});
