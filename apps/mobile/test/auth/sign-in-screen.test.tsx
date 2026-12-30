import { AUTH_MESSAGES } from "@repo/auth";
import { act, fireEvent, screen, within } from "@testing-library/react-native";
import { router } from "expo-router";

import { UNLOCK_SETTING_KEY } from "../../src/features/auth/infrastructure/biometric-authenticator";
import { store, stored } from "../expo-secure-store-fake";
import { DEMO_PASSWORD, focusedInputs, landsOn, openAt, press, signedInAlready, type } from "./auth-screens";

/** Signs in with `email` and the demo password. */
async function signInAs(email: string): Promise<void> {
  await type("Email", email);
  await type("Password", DEMO_PASSWORD);
  await press("Sign in");
}

describe("signing in", () => {
  it("leads home, with the session stored on the phone", async () => {
    const app = await openAt("/auth/login");
    expect(screen.getByRole("header", { name: "Welcome back" })).toBeOnTheScreen();
    expect(screen.getByText("Sign in to pick up where you left off.")).toBeOnTheScreen();

    await signInAs("alex@example.com");

    expect(screen.getByRole("button", { name: "Signing in…" })).toBeDisabled();
    await landsOn(app, "/");
    expect(stored("auth.session")).toBeDefined();
  });

  it("returns to the page that asked for it", async () => {
    const app = await openAt("/auth/login?returnTo=%2Ftodos");

    await signInAs("alex@example.com");

    await landsOn(app, "/todos");
  });

  it("leaves no sign-in behind, even one opened before a link to the account", async () => {
    await signedInAlready();
    const app = await openAt("/");
    await act((): void => router.push("/account"));
    await landsOn(app, "/account");
    await press("Sign out");
    await landsOn(app, "/auth/login");
    // A link to the account while signed out: its guard opens a second sign-in.
    await act((): void => router.push("/account"));
    await landsOn(app, "/auth/login");

    await signInAs("alex@example.com");
    await landsOn(app, "/account");
    await act((): void => router.back());

    await landsOn(app, "/");
    expect(screen.queryByRole("header", { name: "Welcome back" })).toBeNull();
  });

  it("goes home instead of to a page outside the app", async () => {
    const app = await openAt("/auth/login?returnTo=https%3A%2F%2Fevil.example");

    await signInAs("alex@example.com");

    await landsOn(app, "/");
  });

  it("says what is missing beside each field, and focuses the first", async () => {
    await openAt("/auth/login");
    focusedInputs();

    await press("Sign in");

    expect(await screen.findByText("Enter your email address")).toBeOnTheScreen();
    expect(screen.getByText("Enter your password")).toBeOnTheScreen();
    expect(focusedInputs()).toEqual(["sign-in-email"]);

    await type("Email", "alex@example.com");
    expect(screen.queryByText("Enter your email address")).toBeNull();
    await press("Sign in");
    expect(focusedInputs()).toEqual(["sign-in-password"]);
  });

  it("never says which of the two was wrong, and keeps what was typed", async () => {
    const app = await openAt("/auth/login");

    await type("Email", "nobody@example.com");
    await type("Password", "Not-the-password-1");
    await press("Sign in");

    expect(await screen.findByText(AUTH_MESSAGES.invalidCredentials)).toBeOnTheScreen();
    expect(screen.getByLabelText("Email")).toHaveDisplayValue("nobody@example.com");
    expect(app.pathname()).toBe("/auth/login");
  });

  it("says when to try again after too many attempts, and when the server is away", async () => {
    await openAt("/auth/login");

    await signInAs("limited@example.com");
    expect(await screen.findByText(AUTH_MESSAGES.tooManyAttempts(15 * 60_000))).toBeOnTheScreen();

    await type("Email", "offline@example.com");
    await press("Sign in");
    expect(await screen.findByText(AUTH_MESSAGES.unavailable)).toBeOnTheScreen();
  });

  it("moves from the email to the password, and sends from the password", async () => {
    const app = await openAt("/auth/login");
    focusedInputs();

    await type("Email", "alex@example.com");
    await fireEvent(screen.getByLabelText("Email"), "submitEditing");
    expect(focusedInputs()).toEqual(["sign-in-password"]);
    await type("Password", DEMO_PASSWORD);
    await fireEvent(screen.getByLabelText("Password"), "submitEditing");

    await landsOn(app, "/");
  });

  it("asks for a code when the account has two-factor on, carrying the page to return to", async () => {
    const app = await openAt("/auth/login?returnTo=%2Ftodos");

    await signInAs("twofactor@example.com");

    await landsOn(app, "/auth/2fa");
    expect(app.params()).toEqual({ challenge: expect.stringMatching(/^mock\./u), returnTo: "/todos" });
  });

  it("asks to verify an address that is not verified yet", async () => {
    const app = await openAt("/auth/login");

    await signInAs("unverified@example.com");

    await landsOn(app, "/auth/verify-email");
    expect(app.params()).toEqual({ email: "unverified@example.com" });
  });
});

describe("the other ways in", () => {
  it("emails a link to the address typed, and asks for one first", async () => {
    const app = await openAt("/auth/login");

    await press("Email a link");
    expect(await screen.findByText("Enter your email address")).toBeOnTheScreen();

    await type("Email", "alex@example.com");
    await press("Email a link");
    await landsOn(app, "/auth/magic-link");
    expect(app.params()).toEqual({ email: "alex@example.com" });
  });

  it("signs in with a passkey", async () => {
    const app = await openAt("/auth/login");

    await press("Passkey");

    await landsOn(app, "/");
  });

  it("signs in with a provider, the others waiting meanwhile", async () => {
    const app = await openAt("/auth/login");

    await fireEvent.press(screen.getByTestId("sign-in-provider-github"));
    expect(screen.getByTestId("sign-in-provider-google")).toBeDisabled();

    await landsOn(app, "/");
  });

  it("opens the forgot-password screen with the address typed, or without one", async () => {
    const app = await openAt("/auth/login");

    await press("Forgot password?");
    await landsOn(app, "/auth/forgot-password");
    expect(app.params()).toEqual({});
  });

  it("carries the address typed to the forgot-password screen", async () => {
    const app = await openAt("/auth/login?returnTo=%2Ftodos");

    await type("Email", " Alex@Example.com ");
    await press("Forgot password?");

    await landsOn(app, "/auth/forgot-password");
    expect(app.params()).toEqual({ email: "alex@example.com", returnTo: "/todos" });
  });

  it("swaps to register", async () => {
    const app = await openAt("/auth/login");

    await press("Create an account");

    await landsOn(app, "/auth/register");
  });

  it("lists the demo accounts", async () => {
    await openAt("/auth/login");

    const note = screen.getByTestId("demo-note");

    expect(within(note).getByText(/twofactor@example\.com/u)).toBeOnTheScreen();
    expect(within(note).getByText(new RegExp(DEMO_PASSWORD, "u"))).toBeOnTheScreen();
  });
});

describe("the auth screens' layout", () => {
  it("sends someone signed in already on to where they were going", async () => {
    await signedInAlready();

    const app = await openAt("/auth/register?returnTo=%2Ftodos");

    await landsOn(app, "/todos");
  });

  it("opens sign-in for /auth on its own", async () => {
    const app = await openAt("/auth");

    await landsOn(app, "/auth/login");
    expect(app.params()).toEqual({});
  });

  it("opens sign-in for /auth on its own, keeping returnTo", async () => {
    const app = await openAt("/auth?returnTo=%2Ftodos");

    await landsOn(app, "/auth/login");
    await signInAs("alex@example.com");
    await landsOn(app, "/todos");
  });

  it("leaves a signed-in person on the unlock screen, which is for them", async () => {
    await signedInAlready();
    // Biometric unlock is on, and the prompt is cancelled, so the unlock screen stays.
    store(UNLOCK_SETTING_KEY, "on");

    const app = await openAt("/auth/unlock");

    expect(await screen.findByRole("header", { name: "Unlock your account" })).toBeOnTheScreen();
    expect(app.pathname()).toBe("/auth/unlock");
  });

  it("leaves a signed-in person on a screen an emailed link opened", async () => {
    await signedInAlready();

    const app = await openAt("/auth/verify-email?token=mock.expired");

    await act(async (): Promise<void> => void (await jest.advanceTimersByTimeAsync(1000)));
    expect(app.pathname()).toBe("/auth/verify-email");
  });
});
