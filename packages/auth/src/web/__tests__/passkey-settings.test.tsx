/** @vitest-environment jsdom */
import type { Passkey } from "@repo/contracts";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderToString } from "react-dom/server";
import { afterEach, describe, expect, it, type Mock, vi } from "vite-plus/test";

import { accessibilityViolations } from "../../../test/axe";
import { done, pending, signedOut, unavailable } from "../../../test/web/account-fixtures";
import type { AccountResult } from "../../application/account";
import { AUTH_MESSAGES } from "../../application/messages";
import { PasskeySettings } from "../passkey-settings";

/** Late in the evening of 3 January in UTC, which is already 4 January in Kuala Lumpur. */
const LATE_ON_THE_3RD = Date.UTC(2027, 0, 3, 23, 30);

const LAPTOP: Passkey = {
  id: "pk-laptop",
  name: "MacBook Touch ID",
  createdAt: Date.UTC(2026, 11, 1, 9),
  lastUsedAt: LATE_ON_THE_3RD,
};
const PHONE: Passkey = { id: "pk-phone", name: "Pixel 9", createdAt: Date.UTC(2026, 11, 20, 9) };
const NEW_KEY: Passkey = { id: "pk-new", name: "Passkey on this device", createdAt: Date.UTC(2027, 0, 5, 9) };

type Add = () => Promise<AccountResult<Passkey>>;
type Remove = (id: string) => Promise<AccountResult<undefined>>;

interface Setup {
  readonly addPasskey: Mock<Add>;
  readonly removePasskey: Mock<Remove>;
  readonly onChange: Mock<() => void>;
  readonly onSignedOut: Mock<(message: string) => void>;
  readonly container: HTMLElement;
  readonly rerender: (passkeys: readonly Passkey[]) => void;
}

/** Renders the settings with `passkeys` and commands that work. */
function setup(passkeys: readonly Passkey[]): Setup {
  const addPasskey = vi.fn<Add>().mockResolvedValue(done(NEW_KEY, AUTH_MESSAGES.passkeyAdded));
  const removePasskey = vi.fn<Remove>().mockResolvedValue(done(undefined, AUTH_MESSAGES.passkeyRemoved));
  const onChange = vi.fn<() => void>();
  const onSignedOut = vi.fn<(message: string) => void>();
  const element = (list: readonly Passkey[]): React.JSX.Element => (
    <PasskeySettings
      passkeys={list}
      addPasskey={addPasskey}
      removePasskey={removePasskey}
      onChange={onChange}
      onSignedOut={onSignedOut}
    />
  );
  const view = render(element(passkeys));
  return {
    addPasskey,
    removePasskey,
    onChange,
    onSignedOut,
    container: view.container,
    rerender: (list: readonly Passkey[]): void => view.rerender(element(list)),
  };
}

/** The names of the passkeys listed. */
function listedNames(): string[] {
  return within(screen.getByRole("list", { name: "Your passkeys" }))
    .getAllByRole("listitem")
    .map((item: HTMLElement): string => item.querySelector("p")?.textContent ?? "");
}

const zone = process.env["TZ"];

afterEach((): void => {
  process.env["TZ"] = zone;
});

describe("PasskeySettings", () => {
  it("lists each passkey with its name, when it was added and last used, with no accessibility problems", async () => {
    process.env["TZ"] = "Asia/Kuala_Lumpur";
    const { container } = setup([LAPTOP, PHONE]);

    expect(screen.getByRole("region", { name: "Passkeys" })).toBeInTheDocument();
    expect(listedNames()).toEqual(["MacBook Touch ID", "Pixel 9"]);
    const [laptop, phone] = within(screen.getByRole("list")).getAllByRole("listitem");
    expect(laptop).toHaveTextContent("Added Dec 1, 2026 · Last used Jan 4, 2027");
    expect(phone).toHaveTextContent("Added Dec 20, 2026 · Not used yet");
    expect(laptop?.querySelector("time:last-of-type")).toHaveAttribute("datetime", "2027-01-03T23:30:00.000Z");
    expect(screen.getByRole("button", { name: "Remove MacBook Touch ID" })).toHaveTextContent("Remove");
    expect(await accessibilityViolations(container)).toEqual([]);
  });

  it("writes dates in UTC on the server, which does not know the reader's time zone", () => {
    process.env["TZ"] = "Asia/Kuala_Lumpur";
    const html = renderToString(
      <PasskeySettings passkeys={[LAPTOP]} addPasskey={vi.fn<Add>()} removePasskey={vi.fn<Remove>()} onSignedOut={vi.fn()} />,
    );

    expect(html).toContain("Jan 3, 2027");
  });

  it("says when there are none yet", async () => {
    const { container } = setup([]);

    expect(screen.getByText("No passkeys yet. Add one to sign in on this device without typing a password.")).toBeInTheDocument();
    expect(screen.queryByRole("list")).not.toBeInTheDocument();
    expect(await accessibilityViolations(container)).toEqual([]);
  });

  it("adds a passkey: waits for the device, then lists it, says so and reports the change", async () => {
    const user = userEvent.setup();
    const answer = pending<AccountResult<Passkey>>();
    const { addPasskey, onChange } = setup([]);
    addPasskey.mockReturnValue(answer.promise);

    await user.click(screen.getByRole("button", { name: "Add a passkey" }));
    expect(screen.getByRole("button", { name: "Waiting for your device…" })).toBeDisabled();
    await act(async (): Promise<void> => answer.resolve(done(NEW_KEY, AUTH_MESSAGES.passkeyAdded)));

    expect(listedNames()).toEqual(["Passkey on this device"]);
    expect(screen.getByRole("status")).toHaveTextContent("Passkey added.");
    expect(onChange).toHaveBeenCalledOnce();
  });

  it("says when adding was cancelled, and passes an ended session up", async () => {
    const user = userEvent.setup();
    const { addPasskey, onSignedOut, onChange } = setup([]);
    addPasskey
      .mockResolvedValueOnce({ kind: "error", message: AUTH_MESSAGES.passkeyAddCancelled })
      .mockResolvedValueOnce(signedOut());

    await user.click(screen.getByRole("button", { name: "Add a passkey" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Adding a passkey was cancelled.");

    await user.click(screen.getByRole("button", { name: "Add a passkey" }));
    expect(onSignedOut).toHaveBeenCalledWith(AUTH_MESSAGES.signedOut);
    expect(onChange).not.toHaveBeenCalled();
  });

  it("asks before removing, keeps the passkey on Keep it, and gives the focus back", async () => {
    const user = userEvent.setup();
    const { removePasskey } = setup([LAPTOP, PHONE]);
    const button = screen.getByRole("button", { name: "Remove Pixel 9" });

    await user.click(button);
    const dialog = await screen.findByRole("alertdialog", { name: "Remove “Pixel 9”?" });
    expect(dialog).toHaveAccessibleDescription(
      "You can no longer sign in with this passkey. Your password and other passkeys still work.",
    );
    expect(await accessibilityViolations(dialog)).toEqual([]);

    await user.click(within(dialog).getByRole("button", { name: "Keep it" }));
    await waitFor((): void => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
    expect(removePasskey).not.toHaveBeenCalled();
    expect(listedNames()).toEqual(["MacBook Touch ID", "Pixel 9"]);
    await waitFor((): void => expect(button).toHaveFocus());
  });

  it("removes once confirmed, staying open meanwhile, then puts the focus on adding one", async () => {
    const user = userEvent.setup();
    const answer = pending<AccountResult<undefined>>();
    const { removePasskey, onChange } = setup([LAPTOP, PHONE]);
    removePasskey.mockReturnValue(answer.promise);

    await user.click(screen.getByRole("button", { name: "Remove MacBook Touch ID" }));
    const dialog = await screen.findByRole("alertdialog");
    await user.click(within(dialog).getByRole("button", { name: "Remove passkey" }));
    expect(removePasskey).toHaveBeenCalledWith("pk-laptop");
    expect(within(dialog).getByRole("button", { name: "Removing…" })).toBeDisabled();
    expect(within(dialog).getByRole("button", { name: "Keep it" })).toBeDisabled();
    await user.keyboard("{Escape}");
    expect(screen.getByRole("alertdialog")).toBeInTheDocument();

    await act(async (): Promise<void> => answer.resolve(done(undefined, AUTH_MESSAGES.passkeyRemoved)));
    await waitFor((): void => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
    expect(listedNames()).toEqual(["Pixel 9"]);
    expect(screen.getByRole("status")).toHaveTextContent("Passkey removed.");
    expect(onChange).toHaveBeenCalledOnce();
    await waitFor((): void => expect(screen.getByRole("button", { name: "Add a passkey" })).toHaveFocus());
  });

  it("says in the dialog when removing failed, and passes an ended session up", async () => {
    const user = userEvent.setup();
    const { removePasskey, onSignedOut } = setup([LAPTOP]);
    removePasskey.mockResolvedValueOnce(unavailable()).mockResolvedValueOnce(signedOut());

    await user.click(screen.getByRole("button", { name: "Remove MacBook Touch ID" }));
    const dialog = await screen.findByRole("alertdialog");
    await user.click(within(dialog).getByRole("button", { name: "Remove passkey" }));
    expect(await within(dialog).findByRole("alert")).toHaveTextContent(AUTH_MESSAGES.unavailable);
    // Behind the open dialog, the page is hidden from the accessibility tree, so the row is found by its text.
    expect(screen.getByText("MacBook Touch ID")).toBeInTheDocument();

    await user.click(within(dialog).getByRole("button", { name: "Remove passkey" }));
    expect(onSignedOut).toHaveBeenCalledWith(AUTH_MESSAGES.signedOut);
  });

  it("shows the list the app read again", () => {
    const { rerender } = setup([LAPTOP]);

    rerender([LAPTOP, PHONE]);

    expect(listedNames()).toEqual(["MacBook Touch ID", "Pixel 9"]);
  });

  it("takes its words from props, and works without anyone to tell of a change", async () => {
    const user = userEvent.setup();
    render(
      <PasskeySettings
        passkeys={[PHONE]}
        addPasskey={vi.fn<Add>().mockResolvedValue(done(NEW_KEY, AUTH_MESSAGES.passkeyAdded))}
        removePasskey={vi.fn<Remove>().mockResolvedValue(done(undefined, AUTH_MESSAGES.passkeyRemoved))}
        onSignedOut={vi.fn()}
        labels={{ add: "New passkey", removeNamed: (name: string): string => `Delete ${name}` }}
      />,
    );

    await user.click(screen.getByRole("button", { name: "New passkey" }));
    expect(await screen.findByText("Passkey added.")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Delete Pixel 9" }));
    await user.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Remove passkey" }));
    expect(await screen.findByText("Passkey removed.")).toBeInTheDocument();
  });
});
