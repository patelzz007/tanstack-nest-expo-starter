/** @vitest-environment jsdom */
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createRef } from "react";
import { describe, expect, it, vi } from "vite-plus/test";

import { accessibilityViolations } from "../../../test/axe";
import { TextField } from "../text-field";

describe("TextField", () => {
  it("names its input by the label, passes the input's attributes and ref through, and passes axe", async () => {
    const ref = createRef<HTMLInputElement>();
    const changed = vi.fn<(value: string) => void>();
    const { container } = render(
      <TextField ref={ref} label="Email" name="email" autoComplete="email" onChange={(event) => changed(event.target.value)} />,
    );
    const input = screen.getByLabelText("Email");

    expect(input).toBe(ref.current);
    expect(input).toHaveAttribute("name", "email");
    expect(input).toHaveAttribute("autocomplete", "email");
    expect(input).toHaveAttribute("aria-invalid", "false");
    expect(input).not.toHaveAttribute("aria-describedby");
    await userEvent.setup().type(input, "a");
    expect(changed).toHaveBeenCalledWith("a");
    expect(await accessibilityViolations(container)).toEqual([]);
  });

  it("is invalid while an error has a message, and describes the input with it", async () => {
    const { rerender, container } = render(<TextField id="email" label="Email" errors={[{ message: "Enter your email" }]} />);
    const input = screen.getByLabelText("Email");

    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(input).toHaveAttribute("aria-describedby", "email-error");
    expect(input).toHaveAccessibleDescription("Enter your email");
    expect(await accessibilityViolations(container)).toEqual([]);

    rerender(<TextField id="email" label="Email" errors={[undefined, {}]} />);
    expect(input).toHaveAttribute("aria-invalid", "false");
    expect(input).not.toHaveAttribute("aria-describedby");
  });

  it("describes the input with its hint, before the error", () => {
    const { rerender } = render(<TextField id="email" label="Email" description="We send a link to the new address." />);
    const input = screen.getByLabelText("Email");

    expect(input).toHaveAttribute("aria-describedby", "email-description");
    expect(input).toHaveAccessibleDescription("We send a link to the new address.");

    rerender(
      <TextField id="email" label="Email" description="We send a link to the new address." errors={[{ message: "Too long" }]} />,
    );
    expect(input).toHaveAttribute("aria-describedby", "email-description email-error");
    expect(input).toHaveAccessibleDescription("We send a link to the new address. Too long");
  });

  it("makes its own id when none is given", () => {
    render(<TextField label="Name" description="As others see it" />);

    expect(screen.getByLabelText("Name")).toHaveAccessibleDescription("As others see it");
  });
});
