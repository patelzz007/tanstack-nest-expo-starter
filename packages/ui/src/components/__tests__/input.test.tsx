import { Input } from "@repo/ui/components/input";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

describe("Input", () => {
  it("accepts typing and reports each change", async () => {
    const onChange = vi.fn();
    render(<Input aria-label="Name" onChange={onChange} />);

    await userEvent.type(screen.getByRole("textbox", { name: "Name" }), "Ada");

    expect(screen.getByRole("textbox")).toHaveValue("Ada");
    expect(onChange).toHaveBeenCalledTimes(3);
  });

  it("keeps the controlled value", async () => {
    render(<Input aria-label="Locked" value="fixed" onChange={() => {}} />);

    await userEvent.type(screen.getByRole("textbox"), "x");

    expect(screen.getByRole("textbox")).toHaveValue("fixed");
  });

  it("passes the type through", () => {
    render(<Input type="email" aria-label="Email" />);

    expect(screen.getByRole("textbox", { name: "Email" })).toHaveAttribute("type", "email");
  });

  it("ignores typing when disabled and exposes invalid state", async () => {
    render(<Input aria-label="Code" disabled aria-invalid />);

    await userEvent.type(screen.getByRole("textbox"), "abc");

    expect(screen.getByRole("textbox")).toBeDisabled();
    expect(screen.getByRole("textbox")).toHaveValue("");
    expect(screen.getByRole("textbox")).toBeInvalid();
  });
});
