import { Textarea } from "@repo/ui/components/textarea";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

describe("Textarea", () => {
  it("accepts multi-line input and reports changes", async () => {
    const onChange = vi.fn();
    render(<Textarea aria-label="Bio" onChange={(event) => onChange(event.target.value)} />);

    await userEvent.type(screen.getByRole("textbox", { name: "Bio" }), "one{Enter}two");

    expect(screen.getByRole("textbox")).toHaveValue("one\ntwo");
    expect(onChange).toHaveBeenLastCalledWith("one\ntwo");
  });

  it("rejects typing when disabled", async () => {
    render(<Textarea aria-label="Bio" disabled />);

    await userEvent.type(screen.getByRole("textbox"), "x");

    expect(screen.getByRole("textbox")).toBeDisabled();
    expect(screen.getByRole("textbox")).toHaveValue("");
  });

  it("exposes an invalid state", () => {
    render(<Textarea aria-label="Bio" aria-invalid />);

    expect(screen.getByRole("textbox")).toBeInvalid();
  });
});
