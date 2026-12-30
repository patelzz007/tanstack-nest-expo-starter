/** @vitest-environment jsdom */
import { render, screen, within } from "@testing-library/react";
import { createRef } from "react";
import { describe, expect, it } from "vite-plus/test";

import { NewPasswordField } from "../../src/web/new-password-field";
import { accessibilityViolations } from "../axe";

describe("NewPasswordField", () => {
  it("asks a password manager for a new password and shows no meter until something is typed", () => {
    const ref = createRef<HTMLInputElement>();
    render(<NewPasswordField ref={ref} label="Password" value="" onChange={() => undefined} />);

    expect(screen.getByLabelText("Password")).toBe(ref.current);
    expect(screen.getByLabelText("Password")).toHaveAttribute("autocomplete", "new-password");
    expect(screen.queryByRole("progressbar")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Password")).not.toHaveAttribute("aria-describedby");
  });

  it("leaves the meter out while no rule is met, so nothing describes the input yet", () => {
    render(<NewPasswordField label="Password" value="abc" onChange={() => undefined} />);

    expect(screen.queryByRole("progressbar")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Password")).not.toHaveAttribute("aria-describedby");
  });

  it("measures what is typed against the rules, with a tick for each one met, and passes axe", async () => {
    const { container } = render(<NewPasswordField label="Password" value="Correct-horse" onChange={() => undefined} />);

    const bar = screen.getByRole("progressbar", { name: "Password strength: Fair" });
    expect(bar).toHaveAttribute("aria-valuenow", "40");
    const rules = within(screen.getByRole("list")).getAllByRole("listitem");
    expect(rules.map((rule) => rule.textContent)).toEqual([
      "At least 15 characters",
      "Upper and lower case letters",
      "A number",
      "A symbol",
    ]);
    expect(screen.getByLabelText("Password")).toHaveAccessibleDescription(/Password strength/u);
    expect(await accessibilityViolations(container)).toEqual([]);
  });

  it("colours each level as the mockups do, under the heading given", () => {
    const { rerender, container } = render(
      <NewPasswordField label="Password" meterTitle="Strength" value="a" onChange={() => undefined} />,
    );
    const chip = (): Element | null => container.querySelector("[data-slot=password-strength] span.rounded-full");

    rerender(<NewPasswordField label="Password" meterTitle="Strength" value="aaaaaaaaaaaaaaa" onChange={() => undefined} />);
    expect(screen.getByRole("progressbar", { name: "Strength: Weak" })).toBeInTheDocument();
    expect(chip()).toHaveClass("text-tone-red");

    rerender(
      <NewPasswordField label="Password" meterTitle="Strength" value="Correct-horse-battery" onChange={() => undefined} />,
    );
    expect(screen.getByRole("progressbar", { name: "Strength: Fair" })).toBeInTheDocument();
    expect(chip()).toHaveClass("text-tone-yellow");

    rerender(<NewPasswordField label="Password" meterTitle="Strength" value="Correct-horse-7" onChange={() => undefined} />);
    expect(screen.getByRole("progressbar", { name: "Strength: Good" })).toHaveAttribute("aria-valuenow", "80");
    expect(chip()).toHaveClass("text-tone-blue");

    rerender(
      <NewPasswordField label="Password" meterTitle="Strength" value="Correct-horse-battery-7" onChange={() => undefined} />,
    );
    expect(screen.getByRole("progressbar", { name: "Strength: Strong" })).toHaveAttribute("aria-valuenow", "100");
    expect(chip()).toHaveClass("text-tone-green");
  });

  it("lists what is wrong beside the field", () => {
    render(<NewPasswordField label="Password" value="a" errors={[{ message: "Add a number" }]} onChange={() => undefined} />);

    expect(screen.getByLabelText("Password")).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByText("Add a number")).toBeInTheDocument();
  });
});
