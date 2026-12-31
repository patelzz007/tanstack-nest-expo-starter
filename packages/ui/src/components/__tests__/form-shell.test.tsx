import { FormShell } from "@repo/ui/components/form-shell";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createRef } from "react";

import { accessibilityViolations } from "../../../test/axe";

const submitted = vi.fn<() => void>();

function handleSubmit(event: React.SyntheticEvent<HTMLFormElement>): void {
  event.preventDefault();
  submitted();
}

describe("FormShell", () => {
  beforeEach(() => submitted.mockClear());

  it("submits its fields through the submit button, and forwards its ref to the form", async () => {
    const ref = createRef<HTMLFormElement>();
    const { container } = render(
      <FormShell ref={ref} error={null} isLoading={false} submitLabel="Sign in" loadingLabel="Signing in" onSubmit={handleSubmit}>
        <input aria-label="Email" />
      </FormShell>,
    );

    await userEvent.click(screen.getByRole("button", { name: "Sign in" }));

    expect(submitted).toHaveBeenCalledTimes(1);
    expect(ref.current).toBeInstanceOf(HTMLFormElement);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(await accessibilityViolations(container)).toEqual([]);
  });

  it("announces its error, shows the busy label and places a second action beside the button", () => {
    render(
      <FormShell
        error="Wrong password"
        isLoading
        submitLabel="Sign in"
        loadingLabel="Signing in"
        submitClassName="h-11"
        secondaryAction={<a href="/back">Back</a>}
        onSubmit={handleSubmit}
      >
        <input aria-label="Email" />
      </FormShell>,
    );

    expect(screen.getByRole("alert")).toHaveTextContent("Wrong password");
    expect(screen.getByRole("button", { name: "Signing in" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Signing in" })).toHaveClass("h-11", "sm:flex-1");
    expect(screen.getByRole("link", { name: "Back" })).toBeInTheDocument();
  });
});
