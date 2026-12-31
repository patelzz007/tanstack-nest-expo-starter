/** @vitest-environment jsdom */
import { render, screen, within } from "@testing-library/react";
import { createRef } from "react";
import { describe, expect, it } from "vite-plus/test";

import { accessibilityViolations } from "../../../test/axe";
import { NewPasswordField } from "../new-password-field";

describe("NewPasswordField", () => {
  it("asks a password manager for a new password, and lists every rule as unmet before anything is typed", async () => {
    const ref = createRef<HTMLInputElement>();
    const { container } = render(<NewPasswordField ref={ref} label="Password" value="" onChange={() => undefined} />);
    const input = screen.getByLabelText("Password");

    expect(input).toBe(ref.current);
    expect(input).toHaveAttribute("autocomplete", "new-password");
    expect(screen.queryByRole("progressbar")).not.toBeInTheDocument();
    const rules = within(screen.getByRole("list")).getAllByRole("listitem");
    expect(rules.map((rule) => rule.textContent)).toEqual([
      "Not yet: At least 15 characters",
      "Not yet: Upper and lower case letters",
      "Not yet: A number",
      "Not yet: A symbol",
    ]);
    expect(input).toHaveAccessibleDescription(
      "Not yet: At least 15 characters Not yet: Upper and lower case letters Not yet: A number Not yet: A symbol",
    );
    expect(await accessibilityViolations(container)).toEqual([]);
  });

  it("keeps the bar out while no rule is met, with the rules still listed", () => {
    render(<NewPasswordField label="Password" value="abc" onChange={() => undefined} />);

    expect(screen.queryByRole("progressbar")).not.toBeInTheDocument();
    expect(within(screen.getByRole("list")).getAllByRole("listitem")).toHaveLength(4);
  });

  it("points its description only at what has content: the rules, then the error while there is one", () => {
    const { rerender } = render(<NewPasswordField id="pw" label="Password" value="" onChange={() => undefined} />);
    const input = screen.getByLabelText("Password");
    expect(input).toHaveAttribute("aria-describedby", "pw-description");

    rerender(
      <NewPasswordField id="pw" label="Password" value="" errors={[{ message: "Add a number" }]} onChange={() => undefined} />,
    );
    expect(input).toHaveAttribute("aria-describedby", "pw-description pw-error");
    for (const id of (input.getAttribute("aria-describedby") ?? "").split(" ")) {
      expect(document.getElementById(id)?.textContent).not.toBe("");
    }
  });

  it("says each rule's state in words, in the copy given", () => {
    render(
      <NewPasswordField
        label="Password"
        value="aaaaaaaaaaaaaaa"
        copy={{ ruleMet: "Met:", ruleUnmet: "Missing:", meterTitle: "Strength" }}
        onChange={() => undefined}
      />,
    );

    expect(screen.getByText("Met:")).toBeInTheDocument();
    expect(screen.getAllByText("Missing:")).toHaveLength(3);
    expect(screen.getByRole("progressbar", { name: "Strength: Weak" })).toBeInTheDocument();
  });

  it("measures what is typed against the rules, with a tick for each one met, and passes axe", async () => {
    const { container } = render(<NewPasswordField label="Password" value="Fake-gateways" onChange={() => undefined} />);

    const bar = screen.getByRole("progressbar", { name: "Password strength: Fair" });
    expect(bar).toHaveAttribute("aria-valuenow", "40");
    const rules = within(screen.getByRole("list")).getAllByRole("listitem");
    expect(rules.map((rule) => rule.textContent)).toEqual([
      "Not yet: At least 15 characters",
      "Done: Upper and lower case letters",
      "Not yet: A number",
      "Done: A symbol",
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
      <NewPasswordField label="Password" meterTitle="Strength" value="Fake-gateway-passphra" onChange={() => undefined} />,
    );
    expect(screen.getByRole("progressbar", { name: "Strength: Fair" })).toBeInTheDocument();
    expect(chip()).toHaveClass("text-tone-yellow");

    rerender(<NewPasswordField label="Password" meterTitle="Strength" value="Fake-gateway-79" onChange={() => undefined} />);
    expect(screen.getByRole("progressbar", { name: "Strength: Good" })).toHaveAttribute("aria-valuenow", "80");
    expect(chip()).toHaveClass("text-tone-blue");

    rerender(
      <NewPasswordField label="Password" meterTitle="Strength" value="Fake-gateway-passphrase-9" onChange={() => undefined} />,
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
