/** @vitest-environment jsdom */
import { act, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";

import { type FormFeedback, useFormFeedback } from "../../src/web/form-feedback";

type Field = "email" | "password";
const FIELDS: readonly Field[] = ["email", "password"];

/** Two inputs wired to the feedback, which it hands out through `expose`, and what it shows. */
function Probe({
  expose,
  withPassword = true,
}: {
  readonly expose: (feedback: FormFeedback<Field>) => void;
  readonly withPassword?: boolean;
}): React.JSX.Element {
  const feedback = useFormFeedback<Field>(FIELDS);
  expose(feedback);
  return (
    <div>
      <input aria-label="Email" ref={feedback.inputRef("email")} />
      {withPassword ? <input aria-label="Password" ref={feedback.inputRef("password")} /> : null}
      <p data-testid="form">{feedback.formError ?? "none"}</p>
      <p data-testid="email">
        {feedback
          .fieldErrors("email")
          .map(({ message }) => message)
          .join()}
      </p>
      <p data-testid="password">
        {feedback
          .fieldErrors("password")
          .map(({ message }) => message)
          .join()}
      </p>
    </div>
  );
}

/** Renders the probe and gives back a function that reads the latest feedback. */
function setup(withPassword = true): {
  readonly latest: () => FormFeedback<Field>;
  readonly rerender: (withPassword: boolean) => void;
} {
  let current: FormFeedback<Field> | undefined;
  const expose = (feedback: FormFeedback<Field>): void => {
    current = feedback;
  };
  const view = render(<Probe expose={expose} withPassword={withPassword} />);
  return {
    latest: (): FormFeedback<Field> => {
      if (current === undefined) throw new Error("not rendered");
      return current;
    },
    rerender: (next: boolean): void => view.rerender(<Probe expose={expose} withPassword={next} />),
  };
}

describe("useFormFeedback", () => {
  it("shows nothing at first", () => {
    const { latest } = setup();

    expect(latest().formError).toBeNull();
    expect(latest().fieldErrors("email")).toEqual([]);
    expect(screen.getByTestId("form")).toHaveTextContent("none");
  });

  it("puts a message about one of its fields beside that field, and focuses it", () => {
    const { latest } = setup();

    act(() => latest().show({ message: "That code is not right.", field: "password" }));

    expect(screen.getByTestId("password")).toHaveTextContent("That code is not right.");
    expect(screen.getByTestId("email")).toBeEmptyDOMElement();
    expect(latest().formError).toBeNull();
    expect(screen.getByLabelText("Password")).toHaveFocus();
  });

  it("puts a message without a field, or about a field it does not have, above the form", () => {
    const { latest } = setup();

    act(() => latest().show({ message: "Email or password is incorrect." }));
    expect(screen.getByTestId("form")).toHaveTextContent("Email or password is incorrect.");

    act(() => latest().show({ message: "Your current password is incorrect.", field: "currentPassword" }));
    expect(screen.getByTestId("form")).toHaveTextContent("Your current password is incorrect.");
    expect(screen.getByTestId("password")).toBeEmptyDOMElement();
  });

  it("clears a field's message when that field changes, and keeps it when another does", () => {
    const { latest } = setup();
    act(() => latest().show({ message: "Wrong", field: "email" }));

    act(() => latest().clearField("password"));
    expect(screen.getByTestId("email")).toHaveTextContent("Wrong");

    act(() => latest().clearField("email"));
    expect(screen.getByTestId("email")).toBeEmptyDOMElement();
  });

  it("clears everything as the form is sent again", () => {
    const { latest } = setup();
    act(() => latest().show({ message: "Offline" }));

    act(() => latest().clear());

    expect(latest().formError).toBeNull();
  });

  it("focuses the first invalid field in the form's order, and nothing when none is invalid", () => {
    const { latest } = setup();

    act(() => latest().focusFirst((field) => field === "password" || field === "email"));
    expect(screen.getByLabelText("Email")).toHaveFocus();

    act(() => latest().focusFirst((field) => field === "password"));
    expect(screen.getByLabelText("Password")).toHaveFocus();

    act(() => latest().focusFirst(() => false));
    expect(screen.getByLabelText("Password")).toHaveFocus();
  });

  it("hands out one ref per field and forgets an input once it is gone", () => {
    const { latest, rerender } = setup();
    const first = latest().inputRef("email");

    expect(latest().inputRef("email")).toBe(first);

    rerender(false);
    screen.getByLabelText("Email").focus();
    act(() => latest().show({ message: "Gone", field: "password" }));

    expect(screen.getByLabelText("Email")).toHaveFocus();
  });
});
