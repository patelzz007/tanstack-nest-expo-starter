import { PasswordField } from "@repo/ui/components/password-field";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createRef, useState } from "react";

import { accessibilityViolations } from "../../../test/axe";

afterEach((): void => {
  document.documentElement.className = "";
});

/** A controlled field, the way a form library drives it. */
function Controlled({ onChange }: { readonly onChange: (value: string) => void }): React.JSX.Element {
  const [value, setValue] = useState("");
  return (
    <PasswordField
      label="Password"
      name="password"
      autoComplete="current-password"
      value={value}
      onChange={(event): void => {
        setValue(event.target.value);
        onChange(event.target.value);
      }}
    />
  );
}

describe("PasswordField", () => {
  it("names a masked password input by its label and passes the input's attributes through", async () => {
    const user = userEvent.setup();
    const changed = vi.fn<(value: string) => void>();
    render(<Controlled onChange={changed} />);
    const input = screen.getByLabelText("Password");

    expect(input).toHaveAttribute("type", "password");
    expect(input).toHaveAttribute("name", "password");
    expect(input).toHaveAttribute("autocomplete", "current-password");
    expect(input).toHaveAttribute("aria-invalid", "false");
    expect(input).not.toHaveAttribute("aria-describedby");

    await user.type(input, "Correct-horse");

    expect(input).toHaveValue("Correct-horse");
    expect(changed).toHaveBeenLastCalledWith("Correct-horse");
  });

  it("puts an action at the end of the label's row", () => {
    render(<PasswordField label="Password" labelAction={<a href="/auth/forgot-password">Forgot password?</a>} />);
    const link = screen.getByRole("link", { name: "Forgot password?" });

    expect(link.parentElement).toHaveClass("flex", "justify-between");
    expect(link.parentElement?.firstElementChild).toHaveTextContent("Password");
    expect(screen.getByLabelText("Password")).toBeInTheDocument();
  });

  it("is invalid while an error has a message: it says so, announces it and describes the input with it", () => {
    const { rerender } = render(<PasswordField id="pw" label="Password" errors={[{ message: "Enter your password" }]} />);
    const input = screen.getByLabelText("Password");

    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(input).toHaveAttribute("aria-describedby", "pw-error");
    expect(input).toHaveAccessibleDescription("Enter your password");
    expect(screen.getByRole("alert")).toHaveTextContent("Enter your password");
    expect(document.querySelector('[data-slot="password-field"]')).toHaveAttribute("data-invalid", "true");

    rerender(<PasswordField id="pw" label="Password" errors={[undefined, {}]} />);

    expect(input).toHaveAttribute("aria-invalid", "false");
    expect(input).not.toHaveAttribute("aria-describedby");
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("describes the input with its description, the caller's own description and the error, in that order", () => {
    render(
      <>
        <p id="hint">Use 15 characters or more.</p>
        <PasswordField
          id="new"
          label="New password"
          aria-describedby="hint"
          description={<div>Strength: good</div>}
          errors={[{ message: "Add a symbol" }]}
        />
      </>,
    );
    const input = screen.getByLabelText("New password");

    expect(input).toHaveAttribute("aria-describedby", "hint new-description new-error");
    expect(input).toHaveAccessibleDescription("Use 15 characters or more. Strength: good Add a symbol");
  });

  it("forwards its ref to the input, generates an id when none is given, and styles the field apart from the box", () => {
    const ref = createRef<HTMLInputElement>();
    render(<PasswordField ref={ref} label="Password" fieldClassName="mt-2" className="w-64" />);
    const input = screen.getByLabelText("Password");

    expect(ref.current).toBe(input);
    expect(input.id).not.toBe("");
    expect(document.querySelector('[data-slot="password-field"]')).toHaveClass("mt-2");
  });

  it("still shows and hides the password", async () => {
    const user = userEvent.setup();
    render(<PasswordField label="Password" />);

    await user.click(screen.getByRole("button", { name: "Show password" }));

    expect(screen.getByLabelText("Password")).toHaveAttribute("type", "text");
  });

  it.each(["light", "dark"])("has no serious accessibility problems in the %s theme, valid or not", async (theme) => {
    document.documentElement.className = theme;
    const { container } = render(
      <form aria-label="Sign in">
        <PasswordField label="Password" labelAction={<a href="/auth/forgot-password">Forgot password?</a>} />
        <PasswordField label="New password" description={<p>Strength: good</p>} errors={[{ message: "Add a symbol" }]} />
      </form>,
    );

    expect(await accessibilityViolations(container)).toEqual([]);
  });
});
