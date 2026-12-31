/** @vitest-environment jsdom */
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vite-plus/test";

import { accessibilityViolations } from "../../../test/axe";
import { deferred, fakeGateway } from "../../../test/web/support";
import { AUTH_MESSAGES, type AuthStep, register, signInWithProvider } from "../../index";
import { TEST_EMAILS, TEST_PASSWORD } from "../../testing/index";
import { type RegisterActions, RegisterForm, type RegisterFormProps } from "../register-form";

/** The form's actions over the fake gateway. */
function mockActions(): RegisterActions {
  const gateway = fakeGateway();
  return {
    register: (input) => register(gateway, input),
    signInWithProvider: (provider) => signInWithProvider(gateway, provider),
  };
}

/** Renders the form with the app's two links, and a spy for the next step. */
function setup(props: Partial<RegisterFormProps> = {}): {
  readonly onNextStep: ReturnType<typeof vi.fn<(step: AuthStep) => void>>;
  readonly user: ReturnType<typeof userEvent.setup>;
  readonly container: HTMLElement;
} {
  const onNextStep = vi.fn<(step: AuthStep) => void>();
  const { container } = render(
    <RegisterForm
      actions={mockActions()}
      onNextStep={onNextStep}
      termsLink={<a href="/terms">terms</a>}
      privacyLink={<a href="/privacy">privacy policy</a>}
      {...props}
    />,
  );
  return { onNextStep, user: userEvent.setup(), container };
}

const name = (): HTMLElement => screen.getByLabelText("Full name");
const email = (): HTMLElement => screen.getByLabelText("Email");
const password = (): HTMLElement => screen.getByLabelText("Password");
const terms = (): HTMLElement => screen.getByRole("checkbox", { name: "I accept the terms and privacy policy" });
const submit = (): HTMLElement => screen.getByRole("button", { name: "Create account" });

/** Fills every field validly. */
async function fill(user: ReturnType<typeof userEvent.setup>, address: string = "New.Person@Example.com"): Promise<void> {
  await user.type(name(), "Alex Morgan");
  await user.type(email(), address);
  await user.type(password(), TEST_PASSWORD);
  await user.click(terms());
}

describe("RegisterForm", () => {
  it("labels its fields for people and password managers, links the terms, and passes axe", async () => {
    const { container } = setup();

    expect(name()).toHaveAttribute("autocomplete", "name");
    expect(email()).toHaveAttribute("autocomplete", "email");
    expect(password()).toHaveAttribute("autocomplete", "new-password");
    expect(terms()).toHaveAttribute("aria-checked", "false");
    expect(screen.getByRole("link", { name: "terms" })).toHaveAttribute("href", "/terms");
    expect(screen.getByRole("link", { name: "privacy policy" })).toHaveAttribute("href", "/privacy");
    expect(within(screen.getByRole("group", { name: "Or continue with" })).getAllByRole("button")).toHaveLength(6);
    expect(await accessibilityViolations(container)).toEqual([]);
  });

  it("says what is missing beside each field when sent empty, focuses the first, and passes axe", async () => {
    const { user, onNextStep, container } = setup();

    await user.click(submit());

    expect(await screen.findByText("Enter your name")).toBeInTheDocument();
    expect(screen.getByText("Enter your email address")).toBeInTheDocument();
    expect(screen.getByText("Use at least 15 characters")).toBeInTheDocument();
    expect(screen.getByText("Accept the terms and privacy policy to continue")).toBeInTheDocument();
    expect(terms()).toHaveAttribute("aria-invalid", "true");
    expect(terms()).toHaveAccessibleDescription("Accept the terms and privacy policy to continue");
    expect(name()).toHaveFocus();
    expect(onNextStep).not.toHaveBeenCalled();
    expect(await accessibilityViolations(container)).toEqual([]);
  });

  it("focuses the first field still wrong, here the checkbox, and keeps what was typed", async () => {
    const { user } = setup();
    await user.type(name(), "Alex Morgan");
    await user.type(email(), "alex@example.com");
    await user.type(password(), TEST_PASSWORD);

    await user.click(submit());

    await waitFor(() => expect(terms()).toHaveFocus());
    expect(name()).toHaveValue("Alex Morgan");
    await user.keyboard(" ");
    await waitFor(() => expect(screen.queryByText(/Accept the terms/u)).not.toBeInTheDocument());
  });

  it("measures the password as it is typed", async () => {
    const { user } = setup();

    await user.type(password(), "Fake-gateway-79");

    expect(screen.getByRole("progressbar", { name: "Password strength: Good" })).toBeInTheDocument();
  });

  it("registers with what the server reads, and leads to verifying the address, whether or not it has an account", async () => {
    const { user, onNextStep } = setup();
    await fill(user);

    await user.click(submit());
    await waitFor(() =>
      expect(onNextStep).toHaveBeenCalledWith({
        kind: "verifyEmail",
        email: "new.person@example.com",
        message: AUTH_MESSAGES.registered("new.person@example.com"),
      }),
    );

    await user.clear(email());
    await user.type(email(), `${TEST_EMAILS.signsIn}{Enter}`);
    await waitFor(() =>
      expect(onNextStep).toHaveBeenLastCalledWith(expect.objectContaining({ kind: "verifyEmail", email: TEST_EMAILS.signsIn })),
    );
  });

  it("shows too many tries above the form, and keeps what was typed", async () => {
    const { user } = setup();
    await fill(user, TEST_EMAILS.rateLimited);

    await user.click(submit());

    expect(await screen.findByRole("alert")).toHaveTextContent("Too many attempts.");
    expect(email()).toHaveValue(TEST_EMAILS.rateLimited);
    expect(terms()).toHaveAttribute("aria-checked", "true");
  });

  it("puts a message about the password beside it, and clears it when the password changes", async () => {
    const { user } = setup({
      actions: { ...mockActions(), register: async () => ({ kind: "error", message: "Choose another", field: "password" }) },
    });
    await fill(user);

    await user.click(submit());

    expect(await screen.findByText("Choose another")).toBeInTheDocument();
    expect(password()).toHaveFocus();
    await user.type(password(), "!");
    expect(screen.queryByText("Choose another")).not.toBeInTheDocument();
  });

  it("shows the pending state and sends once", async () => {
    const answer = deferred<AuthStep>();
    const send = vi.fn<RegisterActions["register"]>(() => answer.promise);
    const { user } = setup({ actions: { ...mockActions(), register: send } });
    await fill(user);

    await user.click(submit());
    const pending = await screen.findByRole("button", { name: "Creating account…" });
    expect(pending).toBeDisabled();
    expect(screen.getByRole("button", { name: "Google" })).toBeDisabled();
    const form = password().closest("form");
    if (form !== null) fireEvent.submit(form);
    expect(send).toHaveBeenCalledOnce();

    await act(async () => answer.resolve({ kind: "error", message: "Later" }));
    expect(submit()).toBeEnabled();
  });

  it("continues with a provider", async () => {
    const { user, onNextStep } = setup();

    await user.click(screen.getByRole("button", { name: "Microsoft" }));

    await waitFor(() => expect(onNextStep).toHaveBeenCalledWith(expect.objectContaining({ kind: "go" })));
  });

  it("shows a provider's pending state", async () => {
    const answer = deferred<AuthStep>();
    const { user } = setup({ actions: { ...mockActions(), signInWithProvider: () => answer.promise } });

    await user.click(screen.getByRole("button", { name: "Apple" }));

    expect(screen.getByRole("button", { name: "Google" })).toBeDisabled();
    await act(async () => answer.resolve({ kind: "redirect", url: "https://appleid.apple.com" }));
    expect(screen.getByRole("button", { name: "Google" })).toBeEnabled();
  });

  it("offers only the providers given, and takes other words", () => {
    setup({
      providers: [],
      copy: {
        acceptTerms: ({ terms: t, privacy: p }) => (
          <span>
            I agree to the {t} and the {p}
          </span>
        ),
      },
    });

    expect(screen.queryByRole("group", { name: "Or continue with" })).not.toBeInTheDocument();
    expect(screen.getByRole("checkbox", { name: "I agree to the terms and the privacy policy" })).toBeInTheDocument();
  });
});
