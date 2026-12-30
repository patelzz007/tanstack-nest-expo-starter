/** @vitest-environment jsdom */
import type { BackupCodes, Session, TwoFactorCodeInput, TwoFactorSetup } from "@repo/contracts";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent, { type UserEvent } from "@testing-library/user-event";
import { afterEach, describe, expect, it, type Mock, vi } from "vite-plus/test";

import type { AccountResult, TwoFactorEnabled } from "../../src/application/account";
import { AUTH_MESSAGES } from "../../src/application/messages";
import { BACKUP_CODES_LABELS } from "../../src/web/backup-codes-panel";
import { TwoFactorSettings, type TwoFactorSettingsProps } from "../../src/web/two-factor-settings";
import { accessibilityViolations } from "../axe";
import { done, pending, sessionFor, signedOut, unavailable } from "./account-fixtures";

const SETUP: TwoFactorSetup = {
  secret: "JBSWY3DPEHPK3PXP",
  otpauthUri: "otpauth://totp/Starter:alex%40example.com?secret=JBSWY3DPEHPK3PXP&issuer=Starter",
};
const CODES: BackupCodes = ["ABCD-1234", "EFGH-5678", "JKLM-9012", "NPQR-3456"];
const NEW_CODES: BackupCodes = ["WXYZ-0001", "WXYZ-0002"];

type CodeCommand<TValue> = (input: TwoFactorCodeInput) => Promise<AccountResult<TValue>>;

interface Commands {
  readonly startTwoFactorSetup: Mock<() => Promise<AccountResult<TwoFactorSetup>>>;
  readonly confirmTwoFactorSetup: Mock<CodeCommand<TwoFactorEnabled>>;
  readonly disableTwoFactor: Mock<CodeCommand<Session>>;
  readonly regenerateBackupCodes: Mock<() => Promise<AccountResult<BackupCodes>>>;
  readonly onSessionChange: Mock<(session: Session) => void>;
  readonly onSignedOut: Mock<(message: string) => void>;
}

/** Commands that work, as the mock gateway's do. */
function commands(): Commands {
  return {
    startTwoFactorSetup: vi
      .fn<() => Promise<AccountResult<TwoFactorSetup>>>()
      .mockResolvedValue(done(SETUP, AUTH_MESSAGES.twoFactorReady)),
    confirmTwoFactorSetup: vi
      .fn<CodeCommand<TwoFactorEnabled>>()
      .mockResolvedValue(
        done({ session: sessionFor({ twoFactorEnabled: true }), backupCodes: CODES }, AUTH_MESSAGES.twoFactorEnabled),
      ),
    disableTwoFactor: vi.fn<CodeCommand<Session>>().mockResolvedValue(done(sessionFor(), AUTH_MESSAGES.twoFactorDisabled)),
    regenerateBackupCodes: vi
      .fn<() => Promise<AccountResult<BackupCodes>>>()
      .mockResolvedValue(done(NEW_CODES, AUTH_MESSAGES.backupCodesRegenerated)),
    onSessionChange: vi.fn<(session: Session) => void>(),
    onSignedOut: vi.fn<(message: string) => void>(),
  };
}

/** Renders the settings with `given` commands, on or off. */
function setup(
  isEnabled: boolean,
  given: Commands = commands(),
  extra: Partial<TwoFactorSettingsProps> = {},
): Commands & { readonly container: HTMLElement; readonly rerender: (isEnabled: boolean) => void } {
  const element = (enabled: boolean): React.JSX.Element => <TwoFactorSettings isEnabled={enabled} {...given} {...extra} />;
  const view = render(element(isEnabled));
  return { ...given, container: view.container, rerender: (enabled: boolean): void => view.rerender(element(enabled)) };
}

/** Goes from off to the QR code. */
async function startSetup(user: UserEvent): Promise<void> {
  await user.click(screen.getByRole("button", { name: "Set up two-factor authentication" }));
  await screen.findByRole("heading", { name: "Scan the QR code" });
}

/** Types a code and sends it with the form's button called `submit`. */
async function sendCode(user: UserEvent, code: string, submit: string): Promise<void> {
  const input = screen.getByLabelText("Code from the app");
  await user.clear(input);
  await user.type(input, code);
  await user.click(screen.getByRole("button", { name: submit }));
}

afterEach((): void => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("TwoFactorSettings, off", () => {
  it("says it is off and offers to set it up, with no accessibility problems", async () => {
    const { container } = setup(false);

    expect(screen.getByRole("region", { name: "Two-factor authentication" })).toBeInTheDocument();
    expect(screen.getByText("Off")).toBeInTheDocument();
    expect(screen.getByText("Turn it on so that your password alone is not enough to sign in.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Turn off" })).not.toBeInTheDocument();
    expect(await accessibilityViolations(container)).toEqual([]);
  });

  it("shows the QR code of the URI and the key in groups, focuses the step's heading and says what to do", async () => {
    const user = userEvent.setup();
    const answer = pending<AccountResult<TwoFactorSetup>>();
    const { container, startTwoFactorSetup } = setup(false);
    startTwoFactorSetup.mockReturnValue(answer.promise);

    await user.click(screen.getByRole("button", { name: "Set up two-factor authentication" }));
    expect(screen.getByRole("button", { name: "Setting up…" })).toBeDisabled();
    await act(async (): Promise<void> => answer.resolve(done(SETUP, AUTH_MESSAGES.twoFactorReady)));

    expect(screen.getByRole("heading", { level: 3, name: "Scan the QR code" })).toHaveFocus();
    expect(screen.getByRole("img", { name: "QR code for your authenticator app" })).toBeInTheDocument();
    expect(screen.getByText("JBSW Y3DP EHPK 3PXP")).toBeInTheDocument();
    expect(screen.getByLabelText("Code from the app")).toHaveAttribute("autocomplete", "one-time-code");
    expect(screen.getByLabelText("Code from the app")).toHaveAttribute("inputmode", "numeric");
    expect(screen.getAllByRole("status").map((status) => status.textContent)).toContain(AUTH_MESSAGES.twoFactorReady);
    expect(await accessibilityViolations(container)).toEqual([]);
  });

  it("copies the key as it is, and says when it could not", async () => {
    const user = userEvent.setup();
    setup(false);
    await startSetup(user);

    await user.click(screen.getByRole("button", { name: "Copy setup key" }));
    expect(await navigator.clipboard.readText()).toBe("JBSWY3DPEHPK3PXP");
    expect(await screen.findByText("Setup key copied.")).toBeInTheDocument();

    vi.spyOn(navigator.clipboard, "writeText").mockRejectedValue(new Error("Denied"));
    await user.click(screen.getByRole("button", { name: "Copy setup key" }));
    expect(await screen.findByText("The key could not be copied. Select it and copy it yourself.")).toBeInTheDocument();
  });

  it("asks for six digits, says a wrong code beside the field, then turns on and shows the backup codes once", async () => {
    const user = userEvent.setup();
    const given = commands();
    given.confirmTwoFactorSetup.mockResolvedValueOnce({ kind: "error", message: AUTH_MESSAGES.invalidCode, field: "code" });
    const { container, confirmTwoFactorSetup, onSessionChange } = setup(false, given);
    await startSetup(user);
    const code = screen.getByLabelText("Code from the app");

    await sendCode(user, "12", "Turn on");
    expect(code).toHaveFocus();
    expect(code).toHaveAccessibleDescription(expect.stringContaining("Enter the 6-digit code"));
    expect(confirmTwoFactorSetup).not.toHaveBeenCalled();

    await sendCode(user, "000 000", "Turn on");
    expect(await screen.findByText(AUTH_MESSAGES.invalidCode)).toBeInTheDocument();
    expect(code).toHaveFocus();
    expect(confirmTwoFactorSetup).toHaveBeenLastCalledWith({ code: "000000" });
    await user.type(code, "1");
    expect(screen.queryByText(AUTH_MESSAGES.invalidCode)).not.toBeInTheDocument();

    await sendCode(user, "123456", "Turn on");

    expect(await screen.findByRole("heading", { level: 3, name: "Save your backup codes" })).toHaveFocus();
    expect(
      within(screen.getByRole("list", { name: "Backup codes" }))
        .getAllByRole("listitem")
        .map((item) => item.textContent),
    ).toEqual(CODES);
    expect(screen.getByText("On")).toBeInTheDocument();
    expect(onSessionChange).toHaveBeenCalledWith(sessionFor({ twoFactorEnabled: true }));
    expect(screen.getAllByRole("status").map((status) => status.textContent)).toContain(AUTH_MESSAGES.twoFactorEnabled);
    expect(await accessibilityViolations(container)).toEqual([]);

    await user.click(screen.getByRole("button", { name: "I have saved them" }));
    expect(screen.queryByRole("list", { name: "Backup codes" })).not.toBeInTheDocument();
    expect(screen.getByText("Signing in asks for a code from your authenticator app.")).toHaveFocus();
    expect(screen.getByRole("button", { name: "Turn off" })).toBeInTheDocument();
  });

  it("copies and downloads the backup codes, and says when copying failed", async () => {
    const user = userEvent.setup();
    setup(false);
    await startSetup(user);
    await sendCode(user, "123456", "Turn on");
    await screen.findByRole("list", { name: "Backup codes" });

    await user.click(screen.getByRole("button", { name: "Copy codes" }));
    expect(await navigator.clipboard.readText()).toBe(CODES.join("\n"));
    expect(await screen.findByText("Backup codes copied.")).toBeInTheDocument();

    vi.spyOn(navigator.clipboard, "writeText").mockRejectedValue(new Error("Denied"));
    await user.click(screen.getByRole("button", { name: "Copy codes" }));
    expect(await screen.findByText("The codes could not be copied. Download them instead.")).toBeInTheDocument();

    const files: Blob[] = [];
    const createObjectURL = vi.fn((file: Blob): string => {
      files.push(file);
      return "blob:backup-codes";
    });
    const revokeObjectURL = vi.fn<(url: string) => void>();
    Object.defineProperty(URL, "createObjectURL", { configurable: true, value: createObjectURL });
    Object.defineProperty(URL, "revokeObjectURL", { configurable: true, value: revokeObjectURL });
    const clicked: { download: string; href: string }[] = [];
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function record(
      this: HTMLAnchorElement,
    ): void {
      clicked.push({ download: this.download, href: this.href });
    });
    vi.useFakeTimers({ toFake: ["setTimeout"] });

    fireEvent.click(screen.getByRole("button", { name: "Download" }));

    expect(clicked).toEqual([{ download: "backup-codes.txt", href: "blob:backup-codes" }]);
    expect(document.querySelector("a[download]")).toBeNull();
    expect(await files.at(0)?.text()).toBe(`Two-factor backup codes. Each one signs in once.\n\n${CODES.join("\n")}\n`);
    expect(revokeObjectURL).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1000);
    expect(revokeObjectURL).toHaveBeenCalledWith("blob:backup-codes");
    click.mockRestore();
  });

  it("goes back to the start without a change when the setup is cancelled", async () => {
    const user = userEvent.setup();
    const { confirmTwoFactorSetup } = setup(false);
    await startSetup(user);

    await user.click(screen.getByRole("button", { name: "Cancel" }));

    expect(screen.getByRole("button", { name: "Set up two-factor authentication" })).toHaveFocus();
    expect(screen.queryByRole("img", { name: "QR code for your authenticator app" })).not.toBeInTheDocument();
    expect(confirmTwoFactorSetup).not.toHaveBeenCalled();
  });

  it("says above the settings when the server cannot be reached, and passes an ended session up", async () => {
    const user = userEvent.setup();
    const given = commands();
    given.startTwoFactorSetup.mockResolvedValueOnce(unavailable()).mockResolvedValueOnce(signedOut());
    const { onSignedOut } = setup(false, given);

    await user.click(screen.getByRole("button", { name: "Set up two-factor authentication" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(AUTH_MESSAGES.unavailable);

    await user.click(screen.getByRole("button", { name: "Set up two-factor authentication" }));
    expect(onSignedOut).toHaveBeenCalledWith(AUTH_MESSAGES.signedOut);
  });

  it("passes an ended session up from the code too, and sends a code once however often the form is sent", async () => {
    const user = userEvent.setup();
    const given = commands();
    const answer = pending<AccountResult<TwoFactorEnabled>>();
    given.confirmTwoFactorSetup.mockReturnValue(answer.promise);
    const { onSignedOut, confirmTwoFactorSetup } = setup(false, given);
    await startSetup(user);
    await user.type(screen.getByLabelText("Code from the app"), "123456");
    const form = screen.getByRole("button", { name: "Turn on" }).closest("form");

    await act(async (): Promise<void> => {
      fireEvent.submit(form ?? document.body);
      await Promise.resolve();
    });
    fireEvent.submit(form ?? document.body);
    expect(screen.getByRole("button", { name: "Turning on…" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Cancel" })).toBeDisabled();
    expect(confirmTwoFactorSetup).toHaveBeenCalledTimes(1);

    await act(async (): Promise<void> => answer.resolve(signedOut()));
    expect(onSignedOut).toHaveBeenCalledWith(AUTH_MESSAGES.signedOut);
  });

  it("follows the session when it changes elsewhere, but not halfway through a setup", async () => {
    const user = userEvent.setup();
    const { rerender } = setup(false);

    rerender(true);
    expect(screen.getByText("On")).toBeInTheDocument();
    rerender(false);
    expect(screen.getByText("Off")).toBeInTheDocument();

    await startSetup(user);
    rerender(true);
    expect(screen.getByRole("heading", { name: "Scan the QR code" })).toBeInTheDocument();
  });
});

describe("TwoFactorSettings, on", () => {
  it("says it is on and offers new backup codes and turning it off, with no accessibility problems", async () => {
    const { container } = setup(true);

    expect(screen.getByText("On")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Get new backup codes" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Set up two-factor authentication" })).not.toBeInTheDocument();
    expect(await accessibilityViolations(container)).toEqual([]);
  });

  it("asks for a code to turn off, and goes back to the button when that is cancelled", async () => {
    const user = userEvent.setup();
    const { disableTwoFactor } = setup(true);

    await user.click(screen.getByRole("button", { name: "Turn off" }));
    const code = screen.getByLabelText("Code from the app");
    expect(code).toHaveFocus();
    expect(code).toHaveAccessibleDescription("Enter a code from your authenticator app to turn two-factor authentication off.");

    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.getByRole("button", { name: "Turn off" })).toHaveFocus();
    expect(disableTwoFactor).not.toHaveBeenCalled();
  });

  it("turns off with a code, says so and reports the session", async () => {
    const user = userEvent.setup();
    const { disableTwoFactor, onSessionChange } = setup(true);

    await user.click(screen.getByRole("button", { name: "Turn off" }));
    await user.type(screen.getByLabelText("Code from the app"), "123456{Enter}");

    expect(await screen.findByText("Off")).toBeInTheDocument();
    expect(disableTwoFactor).toHaveBeenCalledWith({ code: "123456" });
    expect(onSessionChange).toHaveBeenCalledWith(sessionFor());
    expect(screen.getByText("Turn it on so that your password alone is not enough to sign in.")).toHaveFocus();
    expect(screen.getAllByRole("status").map((status) => status.textContent)).toContain(AUTH_MESSAGES.twoFactorDisabled);
  });

  it("asks before replacing the backup codes, and changes nothing on Cancel", async () => {
    const user = userEvent.setup();
    const { regenerateBackupCodes } = setup(true);
    const ask = screen.getByRole("button", { name: "Get new backup codes" });

    await user.click(ask);
    const dialog = await screen.findByRole("alertdialog", { name: "Get new backup codes?" });
    expect(dialog).toHaveAccessibleDescription(
      "Your current backup codes stop working at once. Save the new ones somewhere safe.",
    );
    expect(await accessibilityViolations(dialog)).toEqual([]);

    await user.click(within(dialog).getByRole("button", { name: "Cancel" }));
    await waitFor((): void => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
    expect(regenerateBackupCodes).not.toHaveBeenCalled();
    await waitFor((): void => expect(ask).toHaveFocus());
  });

  it("stays open while new codes are on their way, then shows them once", async () => {
    const user = userEvent.setup();
    const answer = pending<AccountResult<BackupCodes>>();
    const { regenerateBackupCodes } = setup(true);
    regenerateBackupCodes.mockReturnValue(answer.promise);

    await user.click(screen.getByRole("button", { name: "Get new backup codes" }));
    const dialog = await screen.findByRole("alertdialog");
    await user.click(within(dialog).getByRole("button", { name: "Get new codes" }));
    expect(within(dialog).getByRole("button", { name: "Getting new codes…" })).toBeDisabled();
    expect(within(dialog).getByRole("button", { name: "Cancel" })).toBeDisabled();

    await user.keyboard("{Escape}");
    expect(screen.getByRole("alertdialog")).toBeInTheDocument();

    await act(async (): Promise<void> => answer.resolve(done(NEW_CODES, AUTH_MESSAGES.backupCodesRegenerated)));
    await waitFor((): void => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
    expect(
      within(screen.getByRole("list", { name: "Backup codes" }))
        .getAllByRole("listitem")
        .map((item) => item.textContent),
    ).toEqual(NEW_CODES);
    expect(screen.getByRole("heading", { name: "Save your backup codes" })).toHaveFocus();
    expect(screen.getAllByRole("status").map((status) => status.textContent)).toContain(AUTH_MESSAGES.backupCodesRegenerated);
  });

  it("says in the dialog when new codes could not be made, and passes an ended session up", async () => {
    const user = userEvent.setup();
    const given = commands();
    given.regenerateBackupCodes.mockResolvedValueOnce(unavailable()).mockResolvedValueOnce(signedOut());
    const { onSignedOut } = setup(true, given);

    await user.click(screen.getByRole("button", { name: "Get new backup codes" }));
    const dialog = await screen.findByRole("alertdialog");
    await user.click(within(dialog).getByRole("button", { name: "Get new codes" }));
    expect(await within(dialog).findByRole("alert")).toHaveTextContent(AUTH_MESSAGES.unavailable);

    await user.click(within(dialog).getByRole("button", { name: "Get new codes" }));
    expect(onSignedOut).toHaveBeenCalledWith(AUTH_MESSAGES.signedOut);
  });

  it("takes its words from props, and works without anyone to tell of a change", async () => {
    const user = userEvent.setup();
    const { onSessionChange: _unused, ...given } = commands();
    render(
      <TwoFactorSettings
        isEnabled
        {...given}
        labels={{ turnOff: "Switch off", backupCodes: { ...BACKUP_CODES_LABELS, saved: "Done" } }}
      />,
    );

    await user.click(screen.getByRole("button", { name: "Switch off" }));
    await user.type(screen.getByLabelText("Code from the app"), "123456{Enter}");
    expect(await screen.findByText("Off")).toBeInTheDocument();

    await startSetup(user);
    await sendCode(user, "123456", "Turn on");
    expect(await screen.findByRole("button", { name: "Done" })).toBeInTheDocument();
  });
});
