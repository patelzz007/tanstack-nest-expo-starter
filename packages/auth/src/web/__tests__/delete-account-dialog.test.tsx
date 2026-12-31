/** @vitest-environment jsdom */
import type { DeleteAccountInput } from "@repo/contracts";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent, { type UserEvent } from "@testing-library/user-event";
import { describe, expect, it, type Mock, vi } from "vite-plus/test";

import { accessibilityViolations } from "../../../test/axe";
import { done, pending, signedOut, unavailable } from "../../../test/web/account-fixtures";
import type { AccountResult } from "../../application/account";
import { AUTH_MESSAGES } from "../../application/messages";
import { DeleteAccountDialog } from "../delete-account-dialog";

type DeleteAccount = (input: DeleteAccountInput) => Promise<AccountResult<undefined>>;

/** Renders the section with `deleteAccount`, and the callbacks it reports to. */
function setup(deleteAccount: DeleteAccount): {
  readonly onDone: Mock<(message: string) => void>;
  readonly onSignedOut: Mock<(message: string) => void>;
  readonly container: HTMLElement;
} {
  const onDone = vi.fn<(message: string) => void>();
  const onSignedOut = vi.fn<(message: string) => void>();
  const { container } = render(<DeleteAccountDialog deleteAccount={deleteAccount} onDone={onDone} onSignedOut={onSignedOut} />);
  return { onDone, onSignedOut, container };
}

/** Opens the dialog and gives it back. */
async function open(user: UserEvent): Promise<HTMLElement> {
  await user.click(screen.getByRole("button", { name: "Delete account" }));
  return screen.findByRole("alertdialog", { name: "Delete your account?" });
}

describe("DeleteAccountDialog", () => {
  it("says what is lost and asks for the password, focused, with no accessibility problems", async () => {
    const user = userEvent.setup();
    const deleteAccount = vi.fn<DeleteAccount>();
    const { container } = setup(deleteAccount);

    expect(screen.getByRole("region", { name: "Delete account" })).toHaveTextContent(
      "Deletes your account and everything in it. This cannot be undone.",
    );
    expect(await accessibilityViolations(container)).toEqual([]);

    const dialog = await open(user);
    expect(dialog).toHaveAccessibleDescription("Enter your password to confirm. Once it is deleted:");
    expect(
      within(dialog)
        .getAllByRole("listitem")
        .map((item) => item.textContent),
    ).toEqual([
      "Your profile, passkeys and two-factor settings are gone for good.",
      "You are signed out on every device.",
      "Nobody, not even an administrator, can bring it back.",
    ]);
    const password = within(dialog).getByLabelText("Password");
    await waitFor((): void => expect(password).toHaveFocus());
    expect(password).toHaveAttribute("autocomplete", "current-password");
    expect(await accessibilityViolations(dialog)).toEqual([]);
    expect(deleteAccount).not.toHaveBeenCalled();
  });

  it("asks for the password before anything is sent", async () => {
    const user = userEvent.setup();
    const deleteAccount = vi.fn<DeleteAccount>();
    setup(deleteAccount);
    const dialog = await open(user);

    await user.click(within(dialog).getByRole("button", { name: "Delete my account" }));

    const password = within(dialog).getByLabelText("Password");
    expect(password).toHaveFocus();
    expect(password).toHaveAccessibleDescription("Enter your password");
    expect(deleteAccount).not.toHaveBeenCalled();
  });

  it("says a wrong password beside the field and keeps the focus there, then drops the message as it changes", async () => {
    const user = userEvent.setup();
    const { onDone } = setup(
      vi.fn<DeleteAccount>().mockResolvedValue({ kind: "error", message: AUTH_MESSAGES.wrongPassword, field: "password" }),
    );
    const dialog = await open(user);
    const password = within(dialog).getByLabelText("Password");

    await user.type(password, "Wrong-horse{Enter}");

    expect(await within(dialog).findByText("That password is incorrect.")).toBeInTheDocument();
    expect(password).toHaveFocus();
    expect(password).toHaveAttribute("aria-invalid", "true");
    expect(onDone).not.toHaveBeenCalled();

    await user.type(password, "x");
    expect(password).toHaveAttribute("aria-invalid", "false");
  });

  it("deletes with the password, staying open meanwhile and sending once, then tells the app", async () => {
    const user = userEvent.setup();
    const answer = pending<AccountResult<undefined>>();
    const deleteAccount = vi.fn<DeleteAccount>().mockReturnValue(answer.promise);
    const { onDone } = setup(deleteAccount);
    const dialog = await open(user);
    await user.type(within(dialog).getByLabelText("Password"), "Fake-gateway-passphrase-9");
    const form = within(dialog).getByRole("button", { name: "Delete my account" }).closest("form");

    await act(async (): Promise<void> => {
      fireEvent.submit(form ?? document.body);
      await Promise.resolve();
    });
    fireEvent.submit(form ?? document.body);

    expect(deleteAccount).toHaveBeenCalledExactlyOnceWith({ password: "Fake-gateway-passphrase-9" });
    expect(within(dialog).getByRole("button", { name: "Deleting…" })).toBeDisabled();
    expect(within(dialog).getByRole("button", { name: "Keep my account" })).toBeDisabled();
    await user.keyboard("{Escape}");
    expect(screen.getByRole("alertdialog")).toBeInTheDocument();

    await act(async (): Promise<void> => answer.resolve(done(undefined, AUTH_MESSAGES.accountDeleted)));
    expect(onDone).toHaveBeenCalledWith("Your account is deleted.");
    await waitFor((): void => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
  });

  it("keeps the account on Cancel, gives the focus back, and starts empty when opened again", async () => {
    const user = userEvent.setup();
    const deleteAccount = vi.fn<DeleteAccount>();
    setup(deleteAccount);
    let dialog = await open(user);
    await user.type(within(dialog).getByLabelText("Password"), "half typed");

    await user.click(within(dialog).getByRole("button", { name: "Keep my account" }));
    await waitFor((): void => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
    await waitFor((): void => expect(screen.getByRole("button", { name: "Delete account" })).toHaveFocus());

    dialog = await open(user);
    expect(within(dialog).getByLabelText("Password")).toHaveValue("");
    expect(deleteAccount).not.toHaveBeenCalled();
  });

  it("says in the dialog when the server cannot be reached, and passes an ended session up", async () => {
    const user = userEvent.setup();
    const { onSignedOut, onDone } = setup(
      vi.fn<DeleteAccount>().mockResolvedValueOnce(unavailable()).mockResolvedValueOnce(signedOut()),
    );
    const dialog = await open(user);
    const password = within(dialog).getByLabelText("Password");

    await user.type(password, "Fake-gateway-passphrase-9{Enter}");
    expect(await within(dialog).findByRole("alert")).toHaveTextContent(AUTH_MESSAGES.unavailable);
    expect(password).toHaveValue("Fake-gateway-passphrase-9");

    await user.click(within(dialog).getByRole("button", { name: "Delete my account" }));
    expect(onSignedOut).toHaveBeenCalledWith(AUTH_MESSAGES.signedOut);
    expect(onDone).not.toHaveBeenCalled();
  });

  it("takes its words from props", () => {
    render(
      <DeleteAccountDialog
        deleteAccount={vi.fn<DeleteAccount>()}
        onDone={vi.fn()}
        onSignedOut={vi.fn()}
        labels={{ action: "Close my account" }}
      />,
    );

    expect(screen.getByRole("button", { name: "Close my account" })).toBeInTheDocument();
  });
});
