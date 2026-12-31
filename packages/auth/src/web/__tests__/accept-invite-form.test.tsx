/** @vitest-environment jsdom */
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vite-plus/test";

import { accessibilityViolations } from "../../../test/axe";
import { deferred, fakeGateway } from "../../../test/web/support";
import { acceptInvite, AUTH_MESSAGES, type AuthStep } from "../../index";
import { TEST_EXPIRED_TOKEN, TEST_INVITE, TEST_INVITE_TOKEN, TEST_PASSWORD } from "../../testing/index";
import { type AcceptInviteActions, AcceptInviteForm, type AcceptInviteFormProps } from "../accept-invite-form";

/** The form's action over the fake gateway, with the invitation's token bound in. */
function mockActions(token: string = TEST_INVITE_TOKEN): AcceptInviteActions {
  const gateway = fakeGateway();
  return { acceptInvite: (input) => acceptInvite(gateway, token, input) };
}

/** Renders the form for the test invitation, and a spy for the next step. */
function setup(props: Partial<AcceptInviteFormProps> = {}): {
  readonly onNextStep: ReturnType<typeof vi.fn<(step: AuthStep) => void>>;
  readonly user: ReturnType<typeof userEvent.setup>;
  readonly container: HTMLElement;
} {
  const onNextStep = vi.fn<(step: AuthStep) => void>();
  const { container } = render(
    <AcceptInviteForm actions={mockActions()} onNextStep={onNextStep} email={TEST_INVITE.email} {...props} />,
  );
  return { onNextStep, user: userEvent.setup(), container };
}

const name = (): HTMLElement => screen.getByLabelText("Full name");
const password = (): HTMLElement => screen.getByLabelText("Password");
const confirm = (): HTMLElement => screen.getByLabelText("Confirm password");
const submit = (): HTMLElement => screen.getByRole("button", { name: "Accept invitation" });

/** Fills every field validly. */
async function fill(user: ReturnType<typeof userEvent.setup>): Promise<void> {
  await user.type(name(), "Sam Rivera");
  await user.type(password(), TEST_PASSWORD);
  await user.type(confirm(), TEST_PASSWORD);
}

describe("AcceptInviteForm", () => {
  it("shows the invited address, fixed, for the password manager too, and passes axe", async () => {
    const { container } = setup();
    const email = screen.getByLabelText("Email");

    expect(email).toHaveValue(TEST_INVITE.email);
    expect(email).toHaveAttribute("readonly");
    expect(email).toHaveAttribute("autocomplete", "username");
    expect(name()).toHaveAttribute("autocomplete", "name");
    expect(password()).toHaveAttribute("autocomplete", "new-password");
    expect(confirm()).toHaveAttribute("autocomplete", "new-password");
    expect(await accessibilityViolations(container)).toEqual([]);
  });

  it("says what is missing beside each field, focuses the first, and passes axe", async () => {
    const { user, onNextStep, container } = setup();

    await user.click(submit());

    expect(await screen.findByText("Enter your name")).toBeInTheDocument();
    expect(screen.getByText("Use at least 15 characters")).toBeInTheDocument();
    expect(name()).toHaveFocus();
    expect(onNextStep).not.toHaveBeenCalled();
    expect(await accessibilityViolations(container)).toEqual([]);
  });

  it("says when the passwords differ, beside the second", async () => {
    const { user } = setup();
    await user.type(name(), "Sam Rivera");
    await user.type(password(), TEST_PASSWORD);
    await user.type(confirm(), "Fake-gateway-passphrase-8{Enter}");

    expect(await screen.findByText("The passwords do not match")).toBeInTheDocument();
    expect(confirm()).toHaveFocus();
  });

  it("creates the account and signs in", async () => {
    const { user, onNextStep } = setup();
    await fill(user);

    await user.click(submit());

    await waitFor(() =>
      expect(onNextStep).toHaveBeenCalledWith(
        expect.objectContaining({
          kind: "go",
          session: expect.objectContaining({ user: expect.objectContaining({ email: TEST_INVITE.email, name: "Sam Rivera" }) }),
        }),
      ),
    );
  });

  it("hands an invitation that expired meanwhile on", async () => {
    const { user, onNextStep } = setup({ actions: mockActions(TEST_EXPIRED_TOKEN) });
    await fill(user);

    await user.click(submit());

    await waitFor(() => expect(onNextStep).toHaveBeenCalledWith({ kind: "linkExpired", message: AUTH_MESSAGES.inviteExpired }));
  });

  it("shows a message about the password beside it, a general one above the form, and keeps what was typed", async () => {
    const answers: AuthStep[] = [
      { kind: "error", message: "Too common", field: "password" },
      { kind: "error", message: AUTH_MESSAGES.unavailable },
    ];
    const { user } = setup({ actions: { acceptInvite: async () => answers.shift() ?? { kind: "error", message: "" } } });
    await fill(user);

    await user.click(submit());
    expect(await screen.findByText("Too common")).toBeInTheDocument();
    expect(password()).toHaveFocus();
    await user.type(password(), "{Backspace}9");
    expect(screen.queryByText("Too common")).not.toBeInTheDocument();

    await user.type(name(), "{Backspace}a");
    await user.type(confirm(), "{Backspace}9{Enter}");
    expect(await screen.findByRole("alert")).toHaveTextContent(AUTH_MESSAGES.unavailable);
    expect(name()).toHaveValue("Sam Rivera");
  });

  it("shows the pending state and sends once", async () => {
    const answer = deferred<AuthStep>();
    const send = vi.fn<AcceptInviteActions["acceptInvite"]>(() => answer.promise);
    const { user } = setup({ actions: { acceptInvite: send }, copy: { submitting: "Creating your account…" } });
    await fill(user);

    await user.click(submit());
    expect(await screen.findByRole("button", { name: "Creating your account…" })).toBeDisabled();
    const form = name().closest("form");
    if (form !== null) fireEvent.submit(form);
    expect(send).toHaveBeenCalledOnce();
    await act(async () => answer.resolve({ kind: "error", message: "Later" }));
  });
});
