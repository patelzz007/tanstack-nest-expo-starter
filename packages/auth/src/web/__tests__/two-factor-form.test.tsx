/** @vitest-environment jsdom */
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeAll, describe, expect, it, vi } from "vite-plus/test";

import { accessibilityViolations } from "../../../test/axe";
import { deferred, fakeGateway } from "../../../test/web/support";
import { AUTH_MESSAGES, type AuthStep, redeemBackupCode, verifyTwoFactor } from "../../index";
import { TEST_BACKUP_CODE, TEST_EMAILS, TEST_EXPIRED_TOKEN, TEST_TWO_FACTOR_CODE, testTokenFor } from "../../testing/index";
import { type TwoFactorActions, TwoFactorForm, type TwoFactorFormProps, type TwoFactorMode } from "../two-factor-form";

beforeAll(() => {
  // input-otp looks for password-manager badges with this; jsdom has none.
  document.elementFromPoint = (): null => null;
});

/** The form's actions over the fake gateway, with a challenge bound in as the app binds it. */
function mockActions(challenge: string = testTokenFor("twoFactor", TEST_EMAILS.twoFactor, Date.now())): TwoFactorActions {
  const gateway = fakeGateway();
  return {
    verifyTwoFactor: (input) => verifyTwoFactor(gateway, challenge, input),
    redeemBackupCode: (input) => redeemBackupCode(gateway, challenge, input),
  };
}

/** Renders the form and spies for the next step and the mode. */
function setup(props: Partial<TwoFactorFormProps> = {}): {
  readonly onNextStep: ReturnType<typeof vi.fn<(step: AuthStep) => void>>;
  readonly onModeChange: ReturnType<typeof vi.fn<(mode: TwoFactorMode) => void>>;
  readonly user: ReturnType<typeof userEvent.setup>;
  readonly container: HTMLElement;
} {
  const onNextStep = vi.fn<(step: AuthStep) => void>();
  const onModeChange = vi.fn<(mode: TwoFactorMode) => void>();
  const { container } = render(
    <TwoFactorForm actions={mockActions()} onNextStep={onNextStep} onModeChange={onModeChange} {...props} />,
  );
  return { onNextStep, onModeChange, user: userEvent.setup(), container };
}

const code = (): HTMLElement => screen.getByRole("textbox", { name: "Authentication code" });
const verify = (): HTMLElement => screen.getByRole("button", { name: "Verify" });

describe("TwoFactorForm", () => {
  it("asks for six digits the phone can fill in, and passes axe", async () => {
    const { container } = setup();

    expect(code()).toHaveAttribute("autocomplete", "one-time-code");
    expect(code()).toHaveAttribute("inputmode", "numeric");
    expect(code()).toHaveAttribute("maxlength", "6");
    expect(code()).not.toHaveFocus();
    expect(await accessibilityViolations(container)).toEqual([]);
  });

  it("says a code is needed when sent short, beside the slots, and passes axe", async () => {
    const { user, onNextStep, container } = setup();

    await user.type(code(), "4821{Enter}");

    expect(await screen.findByText("Enter the 6-digit code")).toBeInTheDocument();
    expect(code()).toHaveAttribute("aria-invalid", "true");
    expect(code()).toHaveFocus();
    expect(onNextStep).not.toHaveBeenCalled();
    expect(await accessibilityViolations(container)).toEqual([]);
  });

  it("takes only digits, and a pasted code with a space in it", async () => {
    const { user, onNextStep } = setup();

    await user.type(code(), "12a");
    expect(code()).toHaveValue("12");
    await user.clear(code());
    await user.click(code());
    await user.paste("123 456");
    expect(code()).toHaveValue(TEST_TWO_FACTOR_CODE);

    await user.click(verify());
    await waitFor(() => expect(onNextStep).toHaveBeenCalledWith(expect.objectContaining({ kind: "go" })));
  });

  it("shows a wrong code beside the slots, keeps it, and clears the message once it is edited", async () => {
    const { user } = setup();

    await user.type(code(), "000000{Enter}");

    expect(await screen.findByText(AUTH_MESSAGES.invalidCode)).toBeInTheDocument();
    expect(code()).toHaveValue("000000");
    expect(code()).toHaveFocus();
    await user.type(code(), "{Backspace}");
    expect(screen.queryByText(AUTH_MESSAGES.invalidCode)).not.toBeInTheDocument();
  });

  it("leads back to sign in when the challenge has expired", async () => {
    const { user, onNextStep } = setup({ actions: mockActions(TEST_EXPIRED_TOKEN) });

    await user.type(code(), `${TEST_TWO_FACTOR_CODE}{Enter}`);

    await waitFor(() => expect(onNextStep).toHaveBeenCalledWith({ kind: "signIn", message: AUTH_MESSAGES.challengeExpired }));
  });

  it("shows a message about the whole form above it", async () => {
    const { user } = setup({
      actions: { ...mockActions(), verifyTwoFactor: async () => ({ kind: "error", message: AUTH_MESSAGES.unavailable }) },
    });

    await user.type(code(), `${TEST_TWO_FACTOR_CODE}{Enter}`);

    expect(await screen.findByRole("alert")).toHaveTextContent(AUTH_MESSAGES.unavailable);
  });

  it("shows the pending state, sends once, and holds the switch to a backup code until the answer", async () => {
    const answer = deferred<AuthStep>();
    const send = vi.fn<TwoFactorActions["verifyTwoFactor"]>(() => answer.promise);
    const { user } = setup({ actions: { ...mockActions(), verifyTwoFactor: send } });
    await user.type(code(), `${TEST_TWO_FACTOR_CODE}{Enter}`);

    expect(await screen.findByRole("button", { name: "Verifying…" })).toBeDisabled();
    const form = code().closest("form");
    if (form !== null) fireEvent.submit(form);
    expect(send).toHaveBeenCalledOnce();
    expect(screen.getByRole("button", { name: "Use a backup code instead" })).toBeDisabled();
    await act(async () => answer.resolve({ kind: "error", message: "Later" }));
    expect(screen.getByRole("button", { name: "Use a backup code instead" })).toBeEnabled();
  });

  it("switches to a backup code and back, telling the page and focusing the new field, and passes axe", async () => {
    const { user, onModeChange, container } = setup();

    await user.click(screen.getByRole("button", { name: "Use a backup code instead" }));

    const backup = screen.getByLabelText("Backup code");
    expect(backup).toHaveFocus();
    expect(backup).toHaveAttribute("autocomplete", "off");
    expect(backup).toHaveAttribute("placeholder", "ABCD-1234");
    expect(onModeChange).toHaveBeenLastCalledWith("backup");
    expect(await accessibilityViolations(container)).toEqual([]);

    await user.click(screen.getByRole("button", { name: "Use your authenticator app instead" }));
    expect(code()).toHaveFocus();
    expect(onModeChange).toHaveBeenLastCalledWith("app");
  });

  it("signs in with a backup code, typed in any case", async () => {
    const { user, onNextStep } = setup();
    await user.click(screen.getByRole("button", { name: "Use a backup code instead" }));

    await user.type(screen.getByLabelText("Backup code"), `${TEST_BACKUP_CODE.toLowerCase()}{Enter}`);

    await waitFor(() => expect(onNextStep).toHaveBeenCalledWith(expect.objectContaining({ kind: "go" })));
  });

  it("says what a backup code looks like, and when one is wrong, beside the field", async () => {
    const { user } = setup();
    await user.click(screen.getByRole("button", { name: "Use a backup code instead" }));
    const backup = screen.getByLabelText("Backup code");

    await user.type(backup, "1234{Enter}");
    expect(await screen.findByText("Enter a backup code such as ABCD-1234")).toBeInTheDocument();
    expect(backup).toHaveFocus();

    await user.clear(backup);
    await user.type(backup, "ZZZZ-9999{Enter}");
    expect(await screen.findByText(AUTH_MESSAGES.invalidBackupCode)).toBeInTheDocument();
    await user.type(backup, "{Backspace}");
    expect(screen.queryByText(AUTH_MESSAGES.invalidBackupCode)).not.toBeInTheDocument();
  });

  it("shows the backup code's pending state, sends it once, and holds the switch back until the answer", async () => {
    const answer = deferred<AuthStep>();
    const send = vi.fn<TwoFactorActions["redeemBackupCode"]>(() => answer.promise);
    const { user } = setup({ actions: { ...mockActions(), redeemBackupCode: send }, onModeChange: undefined });
    await user.click(screen.getByRole("button", { name: "Use a backup code instead" }));
    await user.type(screen.getByLabelText("Backup code"), `${TEST_BACKUP_CODE}{Enter}`);

    expect(await screen.findByRole("button", { name: "Verifying…" })).toBeDisabled();
    const form = screen.getByLabelText("Backup code").closest("form");
    if (form !== null) fireEvent.submit(form);
    expect(send).toHaveBeenCalledOnce();
    expect(screen.getByRole("button", { name: "Use your authenticator app instead" })).toBeDisabled();
    await act(async () => answer.resolve({ kind: "error", message: "Later" }));
    expect(screen.getByRole("button", { name: "Use your authenticator app instead" })).toBeEnabled();
  });
});
