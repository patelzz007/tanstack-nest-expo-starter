import { AUTH_MESSAGES } from "@repo/auth";
import { fireEvent, screen } from "@testing-library/react-native";

import { passwordMeter } from "../../src/features/auth/application/auth-display";
import { focusedInputs, landsOn, openAt, press, STRONG_PASSWORD, type } from "./auth-screens";

/** Fills the form for `email`, ticking the terms. */
async function fillIn(email: string): Promise<void> {
  await type("Full name", "  Alex Morgan ");
  await type("Email", email);
  await type("Password", STRONG_PASSWORD);
  await fireEvent.press(screen.getByRole("checkbox", { name: "I accept the terms and privacy policy" }));
}

describe("registering", () => {
  it("leads to checking the email, with the address, the name and the page to return to", async () => {
    const app = await openAt("/auth/register?returnTo=%2Ftodos");
    expect(screen.getByRole("header", { name: "Create your account" })).toBeOnTheScreen();

    await fillIn("New.Person@Example.com");
    await press("Create account");

    expect(screen.getByRole("button", { name: "Creating account…" })).toBeDisabled();
    await landsOn(app, "/auth/verify-email");
    expect(app.params()).toEqual({ email: "new.person@example.com", name: "Alex Morgan", from: "register", returnTo: "/todos" });
  });

  it("says what is missing beside each field, and focuses the first", async () => {
    await openAt("/auth/register");
    focusedInputs();

    await press("Create account");

    expect(await screen.findByText("Enter your name")).toBeOnTheScreen();
    expect(screen.getByText("Enter your email address")).toBeOnTheScreen();
    expect(screen.getByText("Use at least 15 characters")).toBeOnTheScreen();
    expect(screen.getByText("Accept the terms and privacy policy to continue")).toBeOnTheScreen();
    expect(focusedInputs()).toEqual(["register-name"]);
  });

  it("names the terms when they are all that is missing, which takes no focus", async () => {
    await openAt("/auth/register");
    await fillIn("alex@example.com");
    await fireEvent.press(screen.getByRole("checkbox", { name: "I accept the terms and privacy policy" }));
    focusedInputs();

    await press("Create account");

    expect(await screen.findByText("Accept the terms and privacy policy to continue")).toBeOnTheScreen();
    expect(focusedInputs()).toEqual([]);
    await fireEvent.press(screen.getByRole("checkbox", { name: "I accept the terms and privacy policy" }));
    expect(screen.queryByText("Accept the terms and privacy policy to continue")).toBeNull();
  });

  it("lists the password's rules before anything is typed, and measures it as it is typed", async () => {
    await openAt("/auth/register");
    for (const { label } of passwordMeter("").criteria) {
      expect(screen.getByLabelText(`Not yet: ${label}`)).toBeOnTheScreen();
    }
    expect(passwordMeter("").criteria).toHaveLength(4);
    expect(screen.queryByRole("progressbar")).toBeNull();

    await type("Password", "Correct-horse");
    expect(screen.getByRole("progressbar", { name: "Password strength: Fair" })).toBeOnTheScreen();
    expect(screen.getByLabelText("Not yet: At least 15 characters")).toBeOnTheScreen();
    expect(screen.getAllByLabelText(/^Done: /u).length).toBeGreaterThan(0);

    await type("Password", STRONG_PASSWORD);
    expect(screen.getByRole("progressbar", { name: "Password strength: Strong" })).toBeOnTheScreen();
  });

  it("moves through the fields with the return key", async () => {
    await openAt("/auth/register");
    focusedInputs();

    await fireEvent(screen.getByLabelText("Full name"), "submitEditing");
    await fireEvent(screen.getByLabelText("Email"), "submitEditing");

    expect(focusedInputs()).toEqual(["register-email", "register-password"]);
  });

  it("says when to try again, and when the server is away, keeping what was typed", async () => {
    await openAt("/auth/register");

    await fillIn("limited@example.com");
    await press("Create account");
    expect(await screen.findByText(AUTH_MESSAGES.tooManyAttempts(15 * 60_000))).toBeOnTheScreen();

    await type("Email", "offline@example.com");
    await press("Create account");
    expect(await screen.findByText(AUTH_MESSAGES.unavailable)).toBeOnTheScreen();
    expect(screen.getByLabelText("Full name")).toHaveDisplayValue("  Alex Morgan ");
  });

  it("continues with a provider", async () => {
    const app = await openAt("/auth/register?returnTo=%2Ftodos");

    await fireEvent.press(screen.getByTestId("register-provider-apple"));

    await landsOn(app, "/todos");
  });

  it("swaps to sign-in", async () => {
    const app = await openAt("/auth/register");

    await press("Sign in");

    await landsOn(app, "/auth/login");
  });
});
