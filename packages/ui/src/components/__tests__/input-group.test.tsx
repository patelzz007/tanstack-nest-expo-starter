import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
  InputGroupText,
  InputGroupTextarea,
} from "@repo/ui/components/input-group";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

describe("InputGroup", () => {
  it("focuses the input when the addon is clicked", async () => {
    render(
      <InputGroup>
        <InputGroupAddon>https://</InputGroupAddon>
        <InputGroupInput aria-label="Domain" />
      </InputGroup>,
    );

    await userEvent.click(screen.getByText("https://"));

    expect(screen.getByRole("textbox", { name: "Domain" })).toHaveFocus();
  });

  it("leaves focus on an addon button and does not submit the form", async () => {
    const onClear = vi.fn();
    const onSubmit = vi.fn();
    render(
      <form onSubmit={onSubmit}>
        <InputGroup>
          <InputGroupInput aria-label="Query" />
          <InputGroupAddon align="inline-end">
            <InputGroupButton onClick={onClear}>Clear</InputGroupButton>
          </InputGroupAddon>
        </InputGroup>
      </form>,
    );

    await userEvent.click(screen.getByRole("button", { name: "Clear" }));

    expect(onClear).toHaveBeenCalledTimes(1);
    expect(onSubmit).not.toHaveBeenCalled();
    expect(screen.getByRole("textbox")).not.toHaveFocus();
  });

  it("keeps focus on a button when its icon is clicked", async () => {
    render(
      <InputGroup>
        <InputGroupInput aria-label="Query" />
        <InputGroupAddon>
          <InputGroupButton aria-label="Search">
            <svg data-testid="icon" />
          </InputGroupButton>
        </InputGroupAddon>
      </InputGroup>,
    );

    await userEvent.click(screen.getByTestId("icon"));

    expect(screen.getByRole("textbox")).not.toHaveFocus();
  });

  it("labels a textarea and does nothing on an addon click without an input", async () => {
    render(
      <InputGroup>
        <InputGroupTextarea aria-label="Message" />
        <InputGroupAddon align="block-end">
          <InputGroupText>0/200</InputGroupText>
        </InputGroupAddon>
      </InputGroup>,
    );

    await userEvent.click(screen.getByText("0/200"));

    expect(screen.getByRole("textbox", { name: "Message" })).toHaveAttribute("data-slot", "input-group-control");
    expect(screen.getByRole("textbox")).not.toHaveFocus();
  });

  it("records alignment and size", () => {
    render(
      <InputGroupAddon align="block-end" data-testid="addon">
        <InputGroupButton size="icon-xs" aria-label="Send" />
      </InputGroupAddon>,
    );

    expect(screen.getByTestId("addon")).toHaveAttribute("data-align", "block-end");
    expect(screen.getByRole("button", { name: "Send" })).toHaveAttribute("data-size", "icon-xs");
  });

  it("calls the consumer's onClick on an addon and still focuses the input", async () => {
    const onClick = vi.fn();
    render(
      <InputGroup>
        <InputGroupInput aria-label="Query" />
        <InputGroupAddon onClick={onClick}>@</InputGroupAddon>
      </InputGroup>,
    );

    await userEvent.click(screen.getByText("@"));

    expect(onClick).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("textbox")).toHaveFocus();
  });

  it("nudges a kbd hint through the input-group token", () => {
    render(<InputGroupAddon align="inline-end" data-testid="addon" />);

    expect(screen.getByTestId("addon").className).toContain("me-(--input-group-kbd-nudge)");
  });
});
