/** @vitest-environment jsdom */
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, type Mock, vi } from "vite-plus/test";

import { accessibilityViolations } from "../../../test/axe";
import { done, pending, signedOut, unavailable } from "../../../test/web/account-fixtures";
import type { AccountResult } from "../../application/account";
import { AUTH_MESSAGES } from "../../application/messages";
import { SignOutEverywhere } from "../sign-out-everywhere";

type Command = () => Promise<AccountResult<undefined>>;

/** Renders the section with `signOutEverywhere`, and the callbacks it reports to. */
function setup(signOutEverywhere: Command): {
  readonly onDone: Mock<(message: string) => void>;
  readonly onSignedOut: Mock<(message: string) => void>;
  readonly container: HTMLElement;
} {
  const onDone = vi.fn<(message: string) => void>();
  const onSignedOut = vi.fn<(message: string) => void>();
  const { container } = render(
    <SignOutEverywhere signOutEverywhere={signOutEverywhere} onDone={onDone} onSignedOut={onSignedOut} />,
  );
  return { onDone, onSignedOut, container };
}

describe("SignOutEverywhere", () => {
  it("explains what it does, and asks before doing it, with no accessibility problems", async () => {
    const user = userEvent.setup();
    const command = vi.fn<Command>();
    const { container } = setup(command);

    expect(screen.getByRole("region", { name: "Sign out everywhere" })).toBeInTheDocument();
    expect(await accessibilityViolations(container)).toEqual([]);

    await user.click(screen.getByRole("button", { name: "Sign out everywhere" }));
    const dialog = await screen.findByRole("alertdialog", { name: "Sign out on every device?" });
    expect(dialog).toHaveAccessibleDescription(
      "You are signed out here too. Anyone using your account on another device has to sign in again.",
    );
    expect(await accessibilityViolations(dialog)).toEqual([]);
    expect(command).not.toHaveBeenCalled();
  });

  it("changes nothing on Cancel, and gives the focus back", async () => {
    const user = userEvent.setup();
    const command = vi.fn<Command>();
    setup(command);
    const button = screen.getByRole("button", { name: "Sign out everywhere" });

    await user.click(button);
    await user.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Cancel" }));

    await waitFor((): void => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
    expect(command).not.toHaveBeenCalled();
    await waitFor((): void => expect(button).toHaveFocus());
  });

  it("stays open while it works, then closes and tells the app", async () => {
    const user = userEvent.setup();
    const answer = pending<AccountResult<undefined>>();
    const { onDone } = setup(vi.fn<Command>().mockReturnValue(answer.promise));

    await user.click(screen.getByRole("button", { name: "Sign out everywhere" }));
    const dialog = await screen.findByRole("alertdialog");
    await user.click(within(dialog).getByRole("button", { name: "Sign out everywhere" }));
    expect(within(dialog).getByRole("button", { name: "Signing out…" })).toBeDisabled();
    expect(within(dialog).getByRole("button", { name: "Cancel" })).toBeDisabled();
    await user.keyboard("{Escape}");
    expect(screen.getByRole("alertdialog")).toBeInTheDocument();

    await act(async (): Promise<void> => answer.resolve(done(undefined, AUTH_MESSAGES.signedOutEverywhere)));
    expect(onDone).toHaveBeenCalledWith("You are signed out on every device.");
    await waitFor((): void => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
  });

  it("says in the dialog when the server cannot be reached, forgets it on reopening, and passes an ended session up", async () => {
    const user = userEvent.setup();
    const { onDone, onSignedOut } = setup(
      vi.fn<Command>().mockResolvedValueOnce(unavailable()).mockResolvedValueOnce(signedOut()),
    );

    await user.click(screen.getByRole("button", { name: "Sign out everywhere" }));
    let dialog = await screen.findByRole("alertdialog");
    await user.click(within(dialog).getByRole("button", { name: "Sign out everywhere" }));
    expect(await within(dialog).findByRole("alert")).toHaveTextContent(AUTH_MESSAGES.unavailable);

    await user.keyboard("{Escape}");
    await waitFor((): void => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
    await user.click(screen.getByRole("button", { name: "Sign out everywhere" }));
    dialog = await screen.findByRole("alertdialog");
    expect(within(dialog).queryByRole("alert")).not.toBeInTheDocument();

    await user.click(within(dialog).getByRole("button", { name: "Sign out everywhere" }));
    expect(onSignedOut).toHaveBeenCalledWith(AUTH_MESSAGES.signedOut);
    expect(onDone).not.toHaveBeenCalled();
  });

  it("takes its words from props", async () => {
    render(
      <SignOutEverywhere
        signOutEverywhere={vi.fn<Command>()}
        onDone={vi.fn()}
        onSignedOut={vi.fn()}
        labels={{ action: "End every session" }}
      />,
    );

    expect(screen.getByRole("button", { name: "End every session" })).toBeInTheDocument();
  });
});
