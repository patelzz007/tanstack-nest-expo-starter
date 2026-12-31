/** @vitest-environment jsdom */
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vite-plus/test";

import { accessibilityViolations } from "../../../test/axe";
import { deferred, fakeGateway } from "../../../test/web/support";
import { AUTH_MESSAGES, type AuthStep, requestMagicLink, signIn, signInWithPasskey, signInWithProvider } from "../../index";
import { TEST_EMAILS, TEST_PASSWORD } from "../../testing/index";
import { type SignInActions, SignInForm, type SignInFormProps } from "../sign-in-form";

/** The form's actions, each the real application function over the fake gateway. */
function mockActions(): SignInActions {
  const gateway = fakeGateway();
  return {
    signIn: (input) => signIn(gateway, input),
    requestMagicLink: (input) => requestMagicLink(gateway, input),
    signInWithPasskey: () => signInWithPasskey(gateway),
    signInWithProvider: (provider) => signInWithProvider(gateway, provider),
  };
}

/** Renders the form with the fake's actions unless others are given, and a spy for the next step. */
function setup(props: Partial<SignInFormProps> = {}): {
  readonly onNextStep: ReturnType<typeof vi.fn<(step: AuthStep) => void>>;
  readonly user: ReturnType<typeof userEvent.setup>;
  readonly container: HTMLElement;
} {
  const onNextStep = vi.fn<(step: AuthStep) => void>();
  const user = userEvent.setup();
  const { container } = render(<SignInForm actions={mockActions()} onNextStep={onNextStep} {...props} />);
  return { onNextStep, user, container };
}

const email = (): HTMLElement => screen.getByLabelText("Email");
const password = (): HTMLElement => screen.getByLabelText("Password");
const submit = (): HTMLElement => screen.getByRole("button", { name: "Sign in" });

/** The form around the password field, to send it as a script or an old browser might, past the disabled button. */
function theForm(): HTMLFormElement {
  const form = password().closest("form");
  if (form === null) throw new Error("The password field is not in a form");
  return form;
}

describe("SignInForm", () => {
  it("labels its fields for people and password managers, and passes axe", async () => {
    const { container } = setup({ forgotPassword: <a href="/auth/forgot-password">Forgot password?</a> });

    expect(email()).toHaveAttribute("autocomplete", "username");
    expect(email()).toHaveAttribute("inputmode", "email");
    expect(email()).toHaveAttribute("placeholder", "name@example.com");
    expect(password()).toHaveAttribute("autocomplete", "current-password");
    expect(password()).toHaveAttribute("type", "password");
    expect(screen.getByRole("link", { name: "Forgot password?" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Email me a link" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Use a passkey" })).toBeInTheDocument();
    const providers = screen.getByRole("group", { name: "Or continue with" });
    expect(
      within(providers)
        .getAllByRole("button")
        .map((button) => button.textContent),
    ).toEqual(["Google", "Apple", "Microsoft", "GitHub", "Facebook", "X"]);
    expect(await accessibilityViolations(container)).toEqual([]);
  });

  it("says what is missing beside each field when sent empty, focuses the first, and passes axe", async () => {
    const { user, onNextStep, container } = setup();

    await user.click(submit());

    expect(await screen.findByText("Enter your email address")).toBeInTheDocument();
    expect(screen.getByText("Enter your password")).toBeInTheDocument();
    expect(email()).toHaveAttribute("aria-invalid", "true");
    expect(email()).toHaveFocus();
    expect(onNextStep).not.toHaveBeenCalled();
    expect(await accessibilityViolations(container)).toEqual([]);
  });

  it("checks again while typing once sent, and focuses the first field still wrong", async () => {
    const { user } = setup();
    await user.click(submit());
    await screen.findByText("Enter your email address");

    await user.type(email(), "alex@");
    expect(await screen.findByText("Enter an email address such as name@example.com")).toBeInTheDocument();
    await user.type(email(), "example.com");
    await waitFor(() => expect(screen.queryByText(/Enter an email address/u)).not.toBeInTheDocument());

    await user.click(submit());
    await waitFor(() => expect(password()).toHaveFocus());
  });

  it("signs in on Enter with the address as the server reads it, and hands the step on", async () => {
    const { user, onNextStep } = setup();

    await user.type(email(), "  Alex@Example.com ");
    await user.type(password(), `${TEST_PASSWORD}{Enter}`);

    await waitFor(() => expect(onNextStep).toHaveBeenCalledOnce());
    expect(onNextStep).toHaveBeenCalledWith(
      expect.objectContaining({
        kind: "go",
        session: expect.objectContaining({ user: expect.objectContaining({ email: TEST_EMAILS.signsIn }) }),
      }),
    );
  });

  it("passes on a two-factor challenge and an unverified address", async () => {
    const { user, onNextStep } = setup();

    await user.type(email(), TEST_EMAILS.twoFactor);
    await user.type(password(), `${TEST_PASSWORD}{Enter}`);
    await waitFor(() => expect(onNextStep).toHaveBeenLastCalledWith(expect.objectContaining({ kind: "twoFactor" })));

    await user.clear(email());
    await user.type(email(), `${TEST_EMAILS.unverified}{Enter}`);
    await waitFor(() =>
      expect(onNextStep).toHaveBeenLastCalledWith(
        expect.objectContaining({ kind: "verifyEmail", email: TEST_EMAILS.unverified }),
      ),
    );
  });

  it("shows a wrong password above the form without saying which field, and keeps what was typed", async () => {
    const { user, onNextStep, container } = setup();

    await user.type(email(), "nobody@example.com");
    await user.type(password(), "not-the-password{Enter}");

    expect(await screen.findByRole("alert")).toHaveTextContent(AUTH_MESSAGES.invalidCredentials);
    expect(email()).toHaveValue("nobody@example.com");
    expect(password()).toHaveValue("not-the-password");
    expect(email()).toHaveAttribute("aria-invalid", "false");
    expect(onNextStep).not.toHaveBeenCalled();
    expect(await accessibilityViolations(container)).toEqual([]);
  });

  it("says how long to wait after too many tries, and when the server cannot be reached", async () => {
    const { user } = setup();

    await user.type(email(), TEST_EMAILS.rateLimited);
    await user.type(password(), `${TEST_PASSWORD}{Enter}`);
    expect(await screen.findByRole("alert")).toHaveTextContent("Too many attempts. Try again in 15 minutes.");

    await user.clear(email());
    await user.type(email(), `${TEST_EMAILS.offline}{Enter}`);
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent(AUTH_MESSAGES.unavailable));
  });

  it("puts a message about a field beside it, focuses it, and clears it once the field changes", async () => {
    const { user } = setup({
      actions: { ...mockActions(), signIn: async () => ({ kind: "error", message: "Not this one", field: "password" }) },
    });

    await user.type(email(), TEST_EMAILS.signsIn);
    await user.type(password(), `${TEST_PASSWORD}{Enter}`);

    expect(await screen.findByText("Not this one")).toBeInTheDocument();
    expect(password()).toHaveFocus();
    expect(password()).toHaveAttribute("aria-invalid", "true");

    await user.type(password(), "x");
    expect(screen.queryByText("Not this one")).not.toBeInTheDocument();
  });

  it("shows the pending state, and sends once however often Enter is pressed", async () => {
    const answer = deferred<AuthStep>();
    const send = vi.fn<SignInActions["signIn"]>(() => answer.promise);
    const { user, onNextStep } = setup({ actions: { ...mockActions(), signIn: send } });
    await user.type(email(), TEST_EMAILS.signsIn);
    await user.type(password(), `${TEST_PASSWORD}{Enter}`);

    const pending = await screen.findByRole("button", { name: "Signing in…" });
    expect(pending).toBeDisabled();
    expect(screen.getByRole("button", { name: "Use a passkey" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Google" })).toBeDisabled();
    await user.type(password(), "{Enter}");
    fireEvent.submit(theForm());
    await user.click(screen.getByRole("button", { name: "Use a passkey" }));
    expect(send).toHaveBeenCalledOnce();

    await act(async () => answer.resolve({ kind: "redirect", url: "https://example.com" }));
    expect(onNextStep).toHaveBeenCalledWith({ kind: "redirect", url: "https://example.com" });
    expect(submit()).toBeEnabled();
  });

  it("refuses a second command while one is under way, even before the button turns off", async () => {
    const answer = deferred<AuthStep>();
    const passkey = vi.fn<SignInActions["signInWithPasskey"]>(() => answer.promise);
    const send = vi.fn<SignInActions["signIn"]>();
    const { user } = setup({ actions: { ...mockActions(), signIn: send, signInWithPasskey: passkey } });
    await user.type(email(), TEST_EMAILS.signsIn);
    await user.type(password(), TEST_PASSWORD);

    await user.click(screen.getByRole("button", { name: "Use a passkey" }));
    await user.type(password(), "{Enter}");

    expect(passkey).toHaveBeenCalledOnce();
    expect(send).not.toHaveBeenCalled();
    await act(async () => answer.resolve({ kind: "error", message: AUTH_MESSAGES.passkeyCancelled }));
    expect(screen.getByRole("alert")).toHaveTextContent(AUTH_MESSAGES.passkeyCancelled);
  });

  it("emails a link to the address typed, asking only for the address", async () => {
    const { user, onNextStep } = setup();

    await user.click(screen.getByRole("button", { name: "Email me a link" }));
    expect(await screen.findByText("Enter your email address")).toBeInTheDocument();
    expect(email()).toHaveFocus();
    expect(screen.queryByText("Enter your password")).not.toBeInTheDocument();

    await user.type(email(), "Someone@Example.com");
    expect(screen.queryByText("Enter your email address")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Email me a link" }));

    await waitFor(() =>
      expect(onNextStep).toHaveBeenCalledWith({
        kind: "checkEmail",
        email: "someone@example.com",
        message: AUTH_MESSAGES.magicLinkSent("someone@example.com"),
      }),
    );
  });

  it("shows the link button's pending state", async () => {
    const answer = deferred<AuthStep>();
    const send = vi.fn<SignInActions["signIn"]>();
    const { user } = setup({ actions: { ...mockActions(), signIn: send, requestMagicLink: () => answer.promise } });
    await user.type(email(), TEST_EMAILS.signsIn);
    await user.type(password(), TEST_PASSWORD);

    await user.click(screen.getByRole("button", { name: "Email me a link" }));

    expect(screen.getByRole("button", { name: "Email me a link" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Use a passkey" })).toBeDisabled();
    await user.click(submit());
    expect(send).not.toHaveBeenCalled();
    await act(async () => answer.resolve({ kind: "error", message: "Later" }));
    expect(screen.getByRole("button", { name: "Email me a link" })).toBeEnabled();
  });

  it("signs in with a passkey", async () => {
    const { user, onNextStep } = setup();

    await user.click(screen.getByRole("button", { name: "Use a passkey" }));

    await waitFor(() => expect(onNextStep).toHaveBeenCalledWith(expect.objectContaining({ kind: "go" })));
  });

  it("signs in with the provider pressed, which waits with a spinner while the others are off", async () => {
    const answer = deferred<AuthStep>();
    const provider = vi.fn<SignInActions["signInWithProvider"]>(() => answer.promise);
    const { user, onNextStep } = setup({ actions: { ...mockActions(), signInWithProvider: provider } });

    await user.click(screen.getByRole("button", { name: "GitHub" }));

    expect(provider).toHaveBeenCalledWith("github");
    expect(screen.getByRole("button", { name: "Apple" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Email me a link" })).toBeDisabled();
    await act(async () => answer.resolve({ kind: "redirect", url: "https://github.com/login" }));
    expect(onNextStep).toHaveBeenCalledWith({ kind: "redirect", url: "https://github.com/login" });
  });

  it("shows a notice, starts from a given email, offers only the providers given, and takes other words", () => {
    setup({
      notice: AUTH_MESSAGES.passwordReset,
      defaultEmail: TEST_EMAILS.signsIn,
      providers: [],
      copy: { submit: "Sign in to admin" },
    });

    expect(screen.getByRole("status")).toHaveTextContent(AUTH_MESSAGES.passwordReset);
    expect(email()).toHaveValue(TEST_EMAILS.signsIn);
    expect(screen.queryByRole("group", { name: "Or continue with" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Sign in to admin" })).toBeInTheDocument();
  });
});
