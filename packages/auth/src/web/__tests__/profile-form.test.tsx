/** @vitest-environment jsdom */
import type { ProfileInput, Session } from "@repo/contracts";
import { act, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, type Mock, vi } from "vite-plus/test";

import { accessibilityViolations } from "../../../test/axe";
import { done, pending, sessionFor, signedOut, unavailable } from "../../../test/web/account-fixtures";
import type { AccountResult } from "../../application/account";
import { AUTH_MESSAGES } from "../../application/messages";
import { ProfileForm } from "../profile-form";

type UpdateProfile = (input: ProfileInput) => Promise<AccountResult<Session>>;

/** Renders the form for Alex with `updateProfile`, and the callbacks it reports to. */
function setup(updateProfile: UpdateProfile): {
  readonly onDone: Mock<(session: Session) => void>;
  readonly onSignedOut: Mock<(message: string) => void>;
  readonly container: HTMLElement;
} {
  const onDone = vi.fn<(session: Session) => void>();
  const onSignedOut = vi.fn<(message: string) => void>();
  const { container } = render(
    <ProfileForm user={sessionFor().user} updateProfile={updateProfile} onDone={onDone} onSignedOut={onSignedOut} />,
  );
  return { onDone, onSignedOut, container };
}

describe("ProfileForm", () => {
  it("starts with the name and address in use, in a section named by its heading, with no accessibility problems", async () => {
    const { container } = setup(vi.fn<UpdateProfile>());

    expect(screen.getByRole("region", { name: "Profile" })).toBeInTheDocument();
    expect(screen.getByLabelText("Full name")).toHaveValue("Alex Morgan");
    expect(screen.getByLabelText("Full name")).toHaveAttribute("autocomplete", "name");
    const email = screen.getByLabelText("Email");
    expect(email).toHaveValue("alex@example.com");
    expect(email).toHaveAttribute("type", "email");
    expect(email).toHaveAccessibleDescription("A new address takes effect once you open the link we send to it.");
    expect(email).not.toHaveAttribute("readonly");
    expect(email).not.toHaveClass("read-only:bg-muted");
    expect(screen.getByRole("status")).toBeEmptyDOMElement();
    expect(await accessibilityViolations(container)).toEqual([]);
  });

  it("says nothing until the form is sent, then puts each error beside its field, focuses the first and keeps up while typing", async () => {
    const user = userEvent.setup();
    const updateProfile = vi.fn<UpdateProfile>();
    const { container } = setup(updateProfile);
    const name = screen.getByLabelText("Full name");
    const email = screen.getByLabelText("Email");

    await user.clear(name);
    await user.clear(email);
    await user.type(email, "not an address");
    expect(screen.queryAllByRole("alert")).toEqual([]);

    await user.click(screen.getByRole("button", { name: "Save changes" }));

    expect(name).toHaveFocus();
    expect(name).toHaveAttribute("aria-invalid", "true");
    expect(email).toHaveAttribute("aria-invalid", "true");
    expect(updateProfile).not.toHaveBeenCalled();
    expect(await accessibilityViolations(container)).toEqual([]);

    await user.type(name, "Sam");
    expect(name).toHaveAttribute("aria-invalid", "false");
    expect(email).toHaveAttribute("aria-invalid", "true");

    await user.keyboard("{Enter}");
    expect(email).toHaveFocus();
    expect(email).toHaveValue("not an address");
  });

  it("saves the name with Enter, says so politely and reports the session", async () => {
    const user = userEvent.setup();
    const saved = sessionFor({ name: "Sam Morgan" });
    const updateProfile = vi.fn<UpdateProfile>().mockResolvedValue(done(saved, AUTH_MESSAGES.profileSaved));
    const { onDone } = setup(updateProfile);
    const name = screen.getByLabelText("Full name");

    await user.clear(name);
    await user.type(name, "  Sam Morgan {Enter}");

    expect(await screen.findByRole("status")).toHaveTextContent("Your profile is saved.");
    expect(updateProfile).toHaveBeenCalledWith({ name: "Sam Morgan", email: "alex@example.com" });
    expect(onDone).toHaveBeenCalledWith(saved);
    expect(name).toHaveValue("Sam Morgan");
  });

  it("keeps the address in use after a change of email, and says where the link went", async () => {
    const user = userEvent.setup();
    const updateProfile = vi
      .fn<UpdateProfile>()
      .mockResolvedValue(done(sessionFor(), AUTH_MESSAGES.emailChangeSent("sam@example.com")));
    setup(updateProfile);
    const email = screen.getByLabelText("Email");

    await user.clear(email);
    await user.type(email, " Sam@Example.com");
    await user.click(screen.getByRole("button", { name: "Save changes" }));

    expect(await screen.findByRole("status")).toHaveTextContent(
      "We sent a link to sam@example.com. Your email address changes when you open it.",
    );
    expect(updateProfile).toHaveBeenCalledWith({ name: "Alex Morgan", email: "sam@example.com" });
    expect(email).toHaveValue("alex@example.com");
  });

  it("shows that it is saving, and sends once however often the form is sent meanwhile", async () => {
    const answer = pending<AccountResult<Session>>();
    const updateProfile = vi.fn<UpdateProfile>().mockReturnValue(answer.promise);
    setup(updateProfile);
    const form = screen.getByRole("button", { name: "Save changes" }).closest("form");

    await act(async (): Promise<void> => {
      fireEvent.submit(form ?? document.body);
      await Promise.resolve();
    });
    fireEvent.submit(form ?? document.body);

    const button = screen.getByRole("button", { name: "Saving…" });
    expect(button).toBeDisabled();
    expect(updateProfile).toHaveBeenCalledTimes(1);

    await act(async (): Promise<void> => answer.resolve(done(sessionFor(), AUTH_MESSAGES.profileSaved)));
    expect(screen.getByRole("button", { name: "Save changes" })).toBeEnabled();
  });

  it("keeps what was typed and says what went wrong above the form when the server cannot be reached", async () => {
    const user = userEvent.setup();
    const { onDone } = setup(vi.fn<UpdateProfile>().mockResolvedValue(unavailable()));
    const name = screen.getByLabelText("Full name");

    await user.type(name, " Jr");
    await user.click(screen.getByRole("button", { name: "Save changes" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(AUTH_MESSAGES.unavailable);
    expect(name).toHaveValue("Alex Morgan Jr");
    expect(onDone).not.toHaveBeenCalled();
  });

  it("passes an ended session up, so that the app can send the person to sign in", async () => {
    const user = userEvent.setup();
    const { onSignedOut, onDone } = setup(vi.fn<UpdateProfile>().mockResolvedValue(signedOut()));

    await user.click(screen.getByRole("button", { name: "Save changes" }));

    expect(onSignedOut).toHaveBeenCalledWith(AUTH_MESSAGES.signedOut);
    expect(onDone).not.toHaveBeenCalled();
  });

  it("takes its words from props, and works without anyone to tell of a save", async () => {
    const user = userEvent.setup();
    render(
      <ProfileForm
        user={sessionFor().user}
        updateProfile={vi.fn<UpdateProfile>().mockResolvedValue(done(sessionFor(), AUTH_MESSAGES.profileSaved))}
        onSignedOut={vi.fn<(message: string) => void>()}
        labels={{ title: "Your details", submit: "Save" }}
      />,
    );

    expect(screen.getByRole("heading", { level: 2, name: "Your details" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByRole("status")).toHaveTextContent("Your profile is saved.");
  });

  describe("with a read-only email address", () => {
    it("shows the address, labelled and read-only, and says who changes it", async () => {
      const { container } = render(
        <ProfileForm user={sessionFor().user} updateProfile={vi.fn<UpdateProfile>()} onSignedOut={vi.fn()} emailReadOnly />,
      );

      const email = screen.getByLabelText("Email");
      expect(email).toHaveValue("alex@example.com");
      expect(email).toHaveAttribute("readonly");
      // The muted look hangs on that attribute, so it shows whenever the field cannot be changed.
      expect(email).toHaveClass("read-only:bg-muted", "read-only:text-muted-foreground", "read-only:cursor-default");
      expect(email).not.toBeDisabled();
      expect(email).toHaveAttribute("autocomplete", "email");
      expect(email).toHaveAccessibleDescription("Your email address is changed for you elsewhere.");
      expect(await accessibilityViolations(container)).toEqual([]);
    });

    it("sends the saved address even when the field's value was changed, so only the name can change", async () => {
      const user = userEvent.setup();
      const updateProfile = vi.fn<UpdateProfile>().mockResolvedValue(done(sessionFor(), AUTH_MESSAGES.profileSaved));
      render(<ProfileForm user={sessionFor().user} updateProfile={updateProfile} onSignedOut={vi.fn()} emailReadOnly />);
      fireEvent.change(screen.getByLabelText("Email"), { target: { value: "sam@example.com" } });
      await user.clear(screen.getByLabelText("Full name"));
      await user.type(screen.getByLabelText("Full name"), "Sam Morgan{Enter}");

      expect(await screen.findByText(AUTH_MESSAGES.profileSaved)).toBeInTheDocument();
      expect(updateProfile).toHaveBeenCalledWith({ name: "Sam Morgan", email: "alex@example.com" });
    });
  });
});
