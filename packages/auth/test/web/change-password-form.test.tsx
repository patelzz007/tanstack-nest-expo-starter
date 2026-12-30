/** @vitest-environment jsdom */
import type { ChangePasswordInput } from "@repo/contracts";
import { act, fireEvent, render, screen } from "@testing-library/react";
import userEvent, { type UserEvent } from "@testing-library/user-event";
import { describe, expect, it, type Mock, vi } from "vite-plus/test";

import type { AccountResult } from "../../src/application/account";
import { AUTH_MESSAGES } from "../../src/application/messages";
import { ChangePasswordForm } from "../../src/web/change-password-form";
import { accessibilityViolations } from "../axe";
import { done, pending, signedOut, unavailable } from "./account-fixtures";

type ChangePassword = (input: ChangePasswordInput) => Promise<AccountResult<undefined>>;

const CURRENT = "Correct-horse-battery-7";
const NEW = "Another-long-passw0rd";

/** Renders the form with `changePassword`, and the callbacks it reports to. */
function setup(changePassword: ChangePassword): {
  readonly onDone: Mock<() => void>;
  readonly onSignedOut: Mock<(message: string) => void>;
  readonly container: HTMLElement;
} {
  const onDone = vi.fn<() => void>();
  const onSignedOut = vi.fn<(message: string) => void>();
  const { container } = render(<ChangePasswordForm changePassword={changePassword} onDone={onDone} onSignedOut={onSignedOut} />);
  return { onDone, onSignedOut, container };
}

/** Fills the three fields. */
async function fill(user: UserEvent, current: string, password: string, confirm: string): Promise<void> {
  await user.type(screen.getByLabelText("Current password"), current);
  await user.type(screen.getByLabelText("New password"), password);
  await user.type(screen.getByLabelText("Confirm new password"), confirm);
}

describe("ChangePasswordForm", () => {
  it("asks for the current password and the new one twice, with autofill hints and no accessibility problems", async () => {
    const { container } = setup(vi.fn<ChangePassword>());

    expect(screen.getByRole("region", { name: "Password" })).toBeInTheDocument();
    expect(screen.getByLabelText("Current password")).toHaveAttribute("autocomplete", "current-password");
    expect(screen.getByLabelText("New password")).toHaveAttribute("autocomplete", "new-password");
    expect(screen.getByLabelText("Confirm new password")).toHaveAttribute("autocomplete", "new-password");
    expect(screen.queryByRole("progressbar")).not.toBeInTheDocument();
    expect(await accessibilityViolations(container)).toEqual([]);
  });

  it("measures the new password against the rules as it is typed", async () => {
    const user = userEvent.setup();
    const { container } = setup(vi.fn<ChangePassword>());
    const password = screen.getByLabelText("New password");

    await user.type(password, "abcD");
    expect(screen.getByRole("progressbar", { name: "Password strength: Weak" })).toHaveAttribute("aria-valuenow", "20");

    await user.clear(password);
    await user.type(password, "Abcdefghijk-1234");
    expect(screen.getByRole("progressbar", { name: "Password strength: Good" })).toHaveAttribute("aria-valuenow", "80");
    expect(screen.getByText("At least 15 characters")).toBeInTheDocument();
    expect(password).toHaveAccessibleDescription(expect.stringContaining("Password strength"));
    expect(await accessibilityViolations(container)).toEqual([]);

    await user.clear(password);
    expect(screen.queryByRole("progressbar")).not.toBeInTheDocument();
    expect(password).not.toHaveAttribute("aria-describedby");
  });

  it("says nothing until sent, then focuses the first field to fix and keeps up while typing", async () => {
    const user = userEvent.setup();
    const changePassword = vi.fn<ChangePassword>();
    setup(changePassword);

    await user.click(screen.getByRole("button", { name: "Change password" }));

    const current = screen.getByLabelText("Current password");
    expect(current).toHaveFocus();
    expect(current).toHaveAccessibleDescription("Enter your password");
    expect(changePassword).not.toHaveBeenCalled();

    await user.type(current, CURRENT);
    expect(current).toHaveAttribute("aria-invalid", "false");
    await user.type(screen.getByLabelText("New password"), NEW);
    await user.type(screen.getByLabelText("Confirm new password"), "Another-long-passw0rD{Enter}");

    const confirm = screen.getByLabelText("Confirm new password");
    expect(confirm).toHaveFocus();
    expect(confirm).toHaveAttribute("aria-invalid", "true");
    expect(changePassword).not.toHaveBeenCalled();
  });

  it("refuses the current password as the new one, beside the new one", async () => {
    const user = userEvent.setup();
    setup(vi.fn<ChangePassword>());

    await fill(user, CURRENT, CURRENT, `${CURRENT}{Enter}`);

    const password = screen.getByLabelText("New password");
    expect(password).toHaveFocus();
    expect(password).toHaveAccessibleDescription(expect.stringContaining("Choose a password other than your current one"));
  });

  it("changes the password, empties the fields, says so politely and reports it", async () => {
    const user = userEvent.setup();
    const changePassword = vi.fn<ChangePassword>().mockResolvedValue(done(undefined, AUTH_MESSAGES.passwordChanged));
    const { onDone } = setup(changePassword);

    await fill(user, CURRENT, NEW, NEW);
    await user.click(screen.getByRole("button", { name: "Change password" }));

    expect(await screen.findByRole("status")).toHaveTextContent("Your password is changed.");
    expect(changePassword).toHaveBeenCalledWith({ currentPassword: CURRENT, password: NEW, confirmPassword: NEW });
    expect(onDone).toHaveBeenCalledOnce();
    expect(screen.getByLabelText("Current password")).toHaveValue("");
    expect(screen.getByLabelText("New password")).toHaveValue("");
  });

  it("says a wrong current password beside it, focuses it, keeps the rest, and drops the message once it changes", async () => {
    const user = userEvent.setup();
    const changePassword = vi
      .fn<ChangePassword>()
      .mockResolvedValue({ kind: "error", message: AUTH_MESSAGES.wrongCurrentPassword, field: "currentPassword" });
    const { onDone } = setup(changePassword);
    const current = screen.getByLabelText("Current password");

    await fill(user, "Wrong-horse-battery-7", NEW, NEW);
    await user.click(screen.getByRole("button", { name: "Change password" }));

    expect(await screen.findByText("Your current password is incorrect.")).toBeInTheDocument();
    expect(current).toHaveFocus();
    expect(current).toHaveAccessibleDescription("Your current password is incorrect.");
    expect(screen.getByLabelText("New password")).toHaveValue(NEW);
    expect(onDone).not.toHaveBeenCalled();

    await user.type(current, "x");
    expect(current).toHaveAttribute("aria-invalid", "false");
  });

  it("shows that it is working, and sends once however often the form is sent meanwhile", async () => {
    const user = userEvent.setup();
    const answer = pending<AccountResult<undefined>>();
    const changePassword = vi.fn<ChangePassword>().mockReturnValue(answer.promise);
    setup(changePassword);
    await fill(user, CURRENT, NEW, NEW);
    const form = screen.getByRole("button", { name: "Change password" }).closest("form");

    await act(async (): Promise<void> => {
      fireEvent.submit(form ?? document.body);
      await Promise.resolve();
    });
    fireEvent.submit(form ?? document.body);

    expect(screen.getByRole("button", { name: "Changing password…" })).toBeDisabled();
    expect(changePassword).toHaveBeenCalledTimes(1);
    await act(async (): Promise<void> => answer.resolve(done(undefined, AUTH_MESSAGES.passwordChanged)));
    expect(screen.getByRole("button", { name: "Change password" })).toBeEnabled();
  });

  it("says above the form when the server cannot be reached, and passes an ended session up", async () => {
    const user = userEvent.setup();
    const changePassword = vi.fn<ChangePassword>().mockResolvedValueOnce(unavailable()).mockResolvedValueOnce(signedOut());
    const { onSignedOut } = setup(changePassword);

    await fill(user, CURRENT, NEW, NEW);
    await user.click(screen.getByRole("button", { name: "Change password" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(AUTH_MESSAGES.unavailable);
    expect(screen.getByLabelText("New password")).toHaveValue(NEW);

    await user.click(screen.getByRole("button", { name: "Change password" }));
    expect(onSignedOut).toHaveBeenCalledWith(AUTH_MESSAGES.signedOut);
    expect(screen.queryByText(AUTH_MESSAGES.unavailable)).not.toBeInTheDocument();
  });

  it("takes its words from props, and works without anyone to tell", async () => {
    const user = userEvent.setup();
    render(
      <ChangePasswordForm
        changePassword={vi.fn<ChangePassword>().mockResolvedValue(done(undefined, AUTH_MESSAGES.passwordChanged))}
        onSignedOut={vi.fn<(message: string) => void>()}
        labels={{ submit: "Save password" }}
      />,
    );

    await fill(user, CURRENT, NEW, NEW);
    await user.click(screen.getByRole("button", { name: "Save password" }));
    expect(await screen.findByRole("status")).toHaveTextContent("Your password is changed.");
  });
});
