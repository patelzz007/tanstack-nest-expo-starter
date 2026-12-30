import { AUTH_MESSAGES } from "@repo/auth";
import { DEMO_EXPIRED_TOKEN, demoTokenFor } from "@repo/auth/mock";
import { fireEvent, screen, within } from "@testing-library/react-native";

import { focusedInputs, landsOn, openAt, press, STRONG_PASSWORD, type } from "./auth-screens";

/** A reset link for alex, as the email would hold it. */
function resetLink(): string {
  return `/auth/reset-password?token=${encodeURIComponent(demoTokenFor("resetPassword", "alex@example.com", Date.now()))}`;
}

describe("asking for a reset link", () => {
  it("says where the link went, in words that reveal no account, and sends it again", async () => {
    await openAt("/auth/forgot-password");
    expect(screen.getByRole("header", { name: "Forgot your password?" })).toBeOnTheScreen();

    await type("Email", "Someone@Example.com");
    await press("Send reset link");
    expect(screen.getByRole("button", { name: "Sending…" })).toBeDisabled();

    expect(await screen.findByRole("header", { name: "Check your email" })).toBeOnTheScreen();
    expect(screen.getByText(AUTH_MESSAGES.passwordResetSent("someone@example.com"))).toBeOnTheScreen();
    await press("Send it again");
    expect(await screen.findByRole("summary")).toHaveTextContent(AUTH_MESSAGES.passwordResetSent("someone@example.com"));
  });

  it("starts with the address the sign-in screen had, and sends from the keyboard", async () => {
    await openAt("/auth/forgot-password?email=alex%40example.com");
    expect(screen.getByLabelText("Email")).toHaveDisplayValue("alex@example.com");

    await fireEvent(screen.getByLabelText("Email"), "submitEditing");

    expect(await screen.findByText(AUTH_MESSAGES.passwordResetSent("alex@example.com"))).toBeOnTheScreen();
  });

  it("asks for an address first, and says when to try again", async () => {
    await openAt("/auth/forgot-password?email=not-an-email");
    expect(screen.getByLabelText("Email")).toHaveDisplayValue("");
    focusedInputs();

    await press("Send reset link");
    expect(await screen.findByText("Enter your email address")).toBeOnTheScreen();
    expect(focusedInputs()).toEqual(["forgot-password-email"]);

    await type("Email", "limited@example.com");
    await press("Send reset link");
    expect(await screen.findByText(AUTH_MESSAGES.tooManyAttempts(15 * 60_000))).toBeOnTheScreen();
  });

  it("goes back to sign in, from the form and once sent", async () => {
    const app = await openAt("/auth/forgot-password");
    await press("Sign in");
    await landsOn(app, "/auth/login");

    const again = await openAt("/auth/forgot-password");
    await type("Email", "alex@example.com");
    await press("Send reset link");
    await fireEvent.press(await screen.findByRole("link", { name: "Sign in" }));
    await landsOn(again, "/auth/login");
  });

  it("opens the emailed link in the demo", async () => {
    const app = await openAt("/auth/forgot-password?returnTo=%2Ftodos");
    await type("Email", "alex@example.com");
    await press("Send reset link");

    await fireEvent.press(within(await screen.findByTestId("demo-note")).getByRole("button", { name: "Open the link" }));

    await landsOn(app, "/auth/reset-password");
    expect(app.params()).toEqual({ token: expect.stringMatching(/^mock\./u), returnTo: "/todos" });
    expect(await screen.findByRole("header", { name: "Choose a new password" })).toBeOnTheScreen();
  });
});

describe("choosing a new password", () => {
  it("saves it, says so, and leads to sign in", async () => {
    const app = await openAt(resetLink());
    expect(screen.getByLabelText("Not yet: At least 15 characters")).toBeOnTheScreen();
    expect(screen.queryByRole("progressbar")).toBeNull();

    await type("New password", STRONG_PASSWORD);
    expect(screen.getByLabelText("Done: At least 15 characters")).toBeOnTheScreen();
    expect(screen.getByRole("progressbar", { name: "Password strength: Strong" })).toBeOnTheScreen();
    await type("Confirm new password", STRONG_PASSWORD);
    await press("Save password");
    expect(screen.getByRole("button", { name: "Saving…" })).toBeDisabled();

    expect(await screen.findByRole("header", { name: "Password changed" })).toBeOnTheScreen();
    expect(screen.getByText(AUTH_MESSAGES.passwordReset)).toBeOnTheScreen();
    await press("Sign in");
    await landsOn(app, "/auth/login");
  });

  it("names what the password lacks, and a confirmation that differs, focusing the first", async () => {
    await openAt(resetLink());
    focusedInputs();

    await type("New password", "Correct-horse");
    await press("Save password");
    expect(await screen.findByText("Use at least 15 characters")).toBeOnTheScreen();
    expect(focusedInputs()).toEqual(["reset-password-password"]);

    await type("New password", STRONG_PASSWORD);
    await fireEvent(screen.getByLabelText("New password"), "submitEditing");
    expect(focusedInputs()).toEqual(["reset-password-confirm"]);
    await type("Confirm new password", "Something-else-entirely-1");
    await fireEvent(screen.getByLabelText("Confirm new password"), "submitEditing");
    expect(await screen.findByText("The passwords do not match")).toBeOnTheScreen();
    expect(focusedInputs()).toEqual(["reset-password-confirm"]);
  });

  it("says when the link has expired, and offers a new one", async () => {
    const app = await openAt(`/auth/reset-password?token=${DEMO_EXPIRED_TOKEN}`);

    await type("New password", STRONG_PASSWORD);
    await type("Confirm new password", STRONG_PASSWORD);
    await press("Save password");

    expect(await screen.findByRole("header", { name: "This link no longer works" })).toBeOnTheScreen();
    expect(screen.getByText(AUTH_MESSAGES.linkExpired)).toBeOnTheScreen();
    await press("Ask for a new link");
    await landsOn(app, "/auth/forgot-password");
  });

  it("says a link without its token no longer works", async () => {
    await openAt("/auth/reset-password");

    expect(screen.getByRole("header", { name: "This link no longer works" })).toBeOnTheScreen();
  });
});
