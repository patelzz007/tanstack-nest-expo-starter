/** @vitest-environment jsdom */
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vite-plus/test";

import { accessibilityViolations } from "../../../test/axe";
import { deferred, fakeGateway } from "../../../test/web/support";
import { AUTH_MESSAGES, type AuthStep, resetPassword } from "../../index";
import { TEST_EMAILS, TEST_EXPIRED_TOKEN, TEST_PASSWORD, testTokenFor } from "../../testing/index";
import { type ResetPasswordActions, ResetPasswordForm, type ResetPasswordFormProps } from "../reset-password-form";

/** The form's action over the fake gateway, with a link's token bound in as the app binds it. */
function mockActions(token: string = testTokenFor("resetPassword", TEST_EMAILS.signsIn, Date.now())): ResetPasswordActions {
  const gateway = fakeGateway();
  return { resetPassword: (input) => resetPassword(gateway, token, input) };
}

/** Renders the form and a spy for the next step. */
function setup(props: Partial<ResetPasswordFormProps> = {}): {
  readonly onNextStep: ReturnType<typeof vi.fn<(step: AuthStep) => void>>;
  readonly user: ReturnType<typeof userEvent.setup>;
  readonly container: HTMLElement;
} {
  const onNextStep = vi.fn<(step: AuthStep) => void>();
  const { container } = render(<ResetPasswordForm actions={mockActions()} onNextStep={onNextStep} {...props} />);
  return { onNextStep, user: userEvent.setup(), container };
}

const password = (): HTMLElement => screen.getByLabelText("New password");
const confirm = (): HTMLElement => screen.getByLabelText("Confirm new password");
const submit = (): HTMLElement => screen.getByRole("button", { name: "Save password" });

describe("ResetPasswordForm", () => {
  it("asks for a new password twice, for a password manager to fill, and passes axe", async () => {
    const { container } = setup();

    expect(password()).toHaveAttribute("autocomplete", "new-password");
    expect(confirm()).toHaveAttribute("autocomplete", "new-password");
    expect(await accessibilityViolations(container)).toEqual([]);
  });

  it("lists the rules a weak password misses beside it, with the meter, and focuses it", async () => {
    const { user, container, onNextStep } = setup();

    await user.type(password(), "Fake-gateways");
    expect(screen.getByRole("progressbar", { name: "Password strength: Fair" })).toBeInTheDocument();
    await user.click(submit());

    expect(await screen.findByText("Use at least 15 characters")).toBeInTheDocument();
    expect(screen.getByText("Add a number")).toBeInTheDocument();
    expect(password()).toHaveFocus();
    expect(onNextStep).not.toHaveBeenCalled();
    expect(await accessibilityViolations(container)).toEqual([]);
  });

  it("says when the two do not match, beside the second, and focuses it", async () => {
    const { user } = setup();

    await user.type(password(), TEST_PASSWORD);
    await user.type(confirm(), `${TEST_PASSWORD}x{Enter}`);

    expect(await screen.findByText("The passwords do not match")).toBeInTheDocument();
    expect(confirm()).toHaveFocus();
    expect(confirm()).toHaveAttribute("aria-invalid", "true");
    await user.type(confirm(), "{Backspace}");
    await waitFor(() => expect(screen.queryByText("The passwords do not match")).not.toBeInTheDocument());
  });

  it("leads back to sign in once the password is changed", async () => {
    const { user, onNextStep } = setup();

    await user.type(password(), TEST_PASSWORD);
    await user.type(confirm(), `${TEST_PASSWORD}{Enter}`);

    await waitFor(() => expect(onNextStep).toHaveBeenCalledWith({ kind: "signIn", message: AUTH_MESSAGES.passwordReset }));
  });

  it("passes an expired link on, for the app to offer a new one", async () => {
    const { user, onNextStep } = setup({ actions: mockActions(TEST_EXPIRED_TOKEN) });

    await user.type(password(), TEST_PASSWORD);
    await user.type(confirm(), `${TEST_PASSWORD}{Enter}`);

    await waitFor(() => expect(onNextStep).toHaveBeenCalledWith({ kind: "linkExpired", message: AUTH_MESSAGES.linkExpired }));
  });

  it("shows a message about the password beside it, and a general one above the form", async () => {
    const answers: AuthStep[] = [
      { kind: "error", message: "Used before", field: "password" },
      { kind: "error", message: AUTH_MESSAGES.unavailable },
    ];
    const { user } = setup({ actions: { resetPassword: async () => answers.shift() ?? { kind: "error", message: "" } } });
    await user.type(password(), TEST_PASSWORD);
    await user.type(confirm(), `${TEST_PASSWORD}{Enter}`);

    expect(await screen.findByText("Used before")).toBeInTheDocument();
    expect(password()).toHaveFocus();
    await user.type(password(), "{Backspace}9");
    expect(screen.queryByText("Used before")).not.toBeInTheDocument();

    await user.click(submit());
    expect(await screen.findByRole("alert")).toHaveTextContent(AUTH_MESSAGES.unavailable);
    expect(password()).toHaveValue(TEST_PASSWORD);
  });

  it("shows the pending state and saves once", async () => {
    const answer = deferred<AuthStep>();
    const send = vi.fn<ResetPasswordActions["resetPassword"]>(() => answer.promise);
    const { user } = setup({ actions: { resetPassword: send } });
    await user.type(password(), TEST_PASSWORD);
    await user.type(confirm(), `${TEST_PASSWORD}{Enter}`);

    expect(await screen.findByRole("button", { name: "Saving…" })).toBeDisabled();
    const form = password().closest("form");
    if (form !== null) fireEvent.submit(form);
    expect(send).toHaveBeenCalledOnce();
    await act(async () => answer.resolve({ kind: "signIn", message: AUTH_MESSAGES.passwordReset }));
  });
});
