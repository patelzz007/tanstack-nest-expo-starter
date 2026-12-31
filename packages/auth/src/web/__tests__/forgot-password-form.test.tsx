/** @vitest-environment jsdom */
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vite-plus/test";

import { accessibilityViolations } from "../../../test/axe";
import { deferred, fakeGateway } from "../../../test/web/support";
import { AUTH_MESSAGES, type AuthStep, requestPasswordReset } from "../../index";
import { TEST_EMAILS } from "../../testing/index";
import { type ForgotPasswordActions, ForgotPasswordForm, type ForgotPasswordFormProps } from "../forgot-password-form";

/** The form's action over the fake gateway. */
function mockActions(): ForgotPasswordActions {
  const gateway = fakeGateway();
  return { requestPasswordReset: (input) => requestPasswordReset(gateway, input) };
}

/** Renders the form and a spy for the next step. */
function setup(props: Partial<ForgotPasswordFormProps> = {}): {
  readonly onNextStep: ReturnType<typeof vi.fn<(step: AuthStep) => void>>;
  readonly user: ReturnType<typeof userEvent.setup>;
  readonly container: HTMLElement;
} {
  const onNextStep = vi.fn<(step: AuthStep) => void>();
  const { container } = render(<ForgotPasswordForm actions={mockActions()} onNextStep={onNextStep} {...props} />);
  return { onNextStep, user: userEvent.setup(), container };
}

const email = (): HTMLElement => screen.getByLabelText("Email");
const submit = (): HTMLElement => screen.getByRole("button", { name: "Send reset link" });

describe("ForgotPasswordForm", () => {
  it("asks for an address, says when it is missing or malformed, and passes axe", async () => {
    const { user, container, onNextStep } = setup();
    expect(email()).toHaveAttribute("autocomplete", "email");
    expect(await accessibilityViolations(container)).toEqual([]);

    await user.click(submit());
    expect(await screen.findByText("Enter your email address")).toBeInTheDocument();
    expect(email()).toHaveFocus();
    expect(await accessibilityViolations(container)).toEqual([]);

    await user.type(email(), "nope");
    expect(await screen.findByText("Enter an email address such as name@example.com")).toBeInTheDocument();
    await user.click(submit());
    expect(onNextStep).not.toHaveBeenCalled();
  });

  it("says the same for an address with an account and one without", async () => {
    const { user, onNextStep } = setup({ defaultEmail: TEST_EMAILS.signsIn });

    await user.type(email(), "{Enter}");
    await waitFor(() =>
      expect(onNextStep).toHaveBeenLastCalledWith({
        kind: "checkEmail",
        email: TEST_EMAILS.signsIn,
        message: AUTH_MESSAGES.passwordResetSent(TEST_EMAILS.signsIn),
      }),
    );

    await user.clear(email());
    await user.type(email(), "Nobody@Example.com{Enter}");
    await waitFor(() =>
      expect(onNextStep).toHaveBeenLastCalledWith({
        kind: "checkEmail",
        email: "nobody@example.com",
        message: AUTH_MESSAGES.passwordResetSent("nobody@example.com"),
      }),
    );
  });

  it("shows when the server cannot be reached above the form, and keeps the address", async () => {
    const { user } = setup();

    await user.type(email(), `${TEST_EMAILS.offline}{Enter}`);

    expect(await screen.findByRole("alert")).toHaveTextContent(AUTH_MESSAGES.unavailable);
    expect(email()).toHaveValue(TEST_EMAILS.offline);
  });

  it("shows the pending state and sends once", async () => {
    const answer = deferred<AuthStep>();
    const send = vi.fn<ForgotPasswordActions["requestPasswordReset"]>(() => answer.promise);
    const { user } = setup({ actions: { requestPasswordReset: send }, copy: { submitting: "Sending the link…" } });
    await user.type(email(), `${TEST_EMAILS.signsIn}{Enter}`);

    expect(await screen.findByRole("button", { name: "Sending the link…" })).toBeDisabled();
    const form = email().closest("form");
    if (form !== null) fireEvent.submit(form);
    expect(send).toHaveBeenCalledOnce();
    await act(async () => answer.resolve({ kind: "error", message: "Later" }));
    expect(submit()).toBeEnabled();
  });
});
