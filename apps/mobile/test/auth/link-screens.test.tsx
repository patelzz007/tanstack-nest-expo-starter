import { AUTH_MESSAGES } from "@repo/auth";
import { DEMO_EXPIRED_TOKEN, demoTokenFor } from "@repo/auth/mock";
import { fireEvent, screen, within } from "@testing-library/react-native";

import { instantRuntime } from "./auth-harness";
import { DEMO_PASSWORD, landsOn, openAt, press, signedInAlready, STRONG_PASSWORD, type } from "./auth-screens";

/** Presses "Open the link" in the demo note. */
async function openTheLink(): Promise<void> {
  await fireEvent.press(within(screen.getByTestId("demo-note")).getByRole("button", { name: "Open the link" }));
}

describe("verifying an address", () => {
  it("follows registering: sends the link again, then the link signs in and returns to the page", async () => {
    const app = await openAt("/auth/register?returnTo=%2Ftodos");
    await type("Full name", "Alex Morgan");
    await type("Email", "new@example.com");
    await type("Password", STRONG_PASSWORD);
    await fireEvent.press(screen.getByRole("checkbox", { name: "I accept the terms and privacy policy" }));
    await press("Create account");

    expect(await screen.findByRole("header", { name: "Check your email" })).toBeOnTheScreen();
    expect(screen.getByText(AUTH_MESSAGES.registered("new@example.com"))).toBeOnTheScreen();
    await press("Send it again");
    expect(await screen.findByText(AUTH_MESSAGES.verificationResent("new@example.com"))).toBeOnTheScreen();

    await openTheLink();
    expect(await screen.findByLabelText("Checking your link")).toBeOnTheScreen();
    await landsOn(app, "/todos");
  });

  it("follows signing in with an address not verified yet, and leads back to sign in for a wrong address", async () => {
    const app = await openAt("/auth/login");
    await type("Email", "unverified@example.com");
    await type("Password", DEMO_PASSWORD);
    await press("Sign in");

    expect(await screen.findByText(AUTH_MESSAGES.emailNotVerified("unverified@example.com"))).toBeOnTheScreen();
    expect(screen.queryByRole("link", { name: "Start over" })).toBeNull();
    await press("Back to sign in");

    await landsOn(app, "/auth/login");
    expect(await screen.findByRole("header", { name: "Welcome back" })).toBeOnTheScreen();
  });

  it("says when to try again", async () => {
    await openAt("/auth/verify-email?email=limited%40example.com");

    await press("Send it again");

    expect(await screen.findByRole("alert")).toHaveTextContent(AUTH_MESSAGES.tooManyAttempts(15 * 60_000));
  });

  it("offers nothing it cannot do without the address", async () => {
    await openAt("/auth/verify-email?email=not-an-email");

    expect(screen.getByText("Open the link in the email we sent you to verify your address.")).toBeOnTheScreen();
    expect(screen.queryByRole("button", { name: "Send it again" })).toBeNull();
    expect(within(screen.getByTestId("demo-note")).queryByRole("button", { name: "Open the link" })).toBeNull();
  });

  it("starts over on register after registering", async () => {
    const app = await openAt("/auth/verify-email?email=new%40example.com&from=register");
    expect(screen.queryByRole("link", { name: "Back to sign in" })).toBeNull();

    await press("Start over");

    await landsOn(app, "/auth/register");
  });

  it("says when the link no longer works, and leads back to sign in", async () => {
    const app = await openAt(`/auth/verify-email?token=${DEMO_EXPIRED_TOKEN}`);

    expect(await screen.findByRole("header", { name: "This link no longer works" })).toBeOnTheScreen();
    await press("Back to sign in");

    await landsOn(app, "/auth/login");
  });
});

describe("signing in with an emailed link", () => {
  it("is asked for on sign-in, sent again, and signs in", async () => {
    const app = await openAt("/auth/login");
    await type("Email", "alex@example.com");
    await press("Email a link");

    expect(await screen.findByText(AUTH_MESSAGES.magicLinkSent("alex@example.com"))).toBeOnTheScreen();
    await press("Send it again");
    expect(await screen.findByRole("summary")).toHaveTextContent(AUTH_MESSAGES.magicLinkSent("alex@example.com"));

    await openTheLink();
    await landsOn(app, "/");
  });

  it("asks for the code of an account with two-factor on, carrying the page to return to", async () => {
    const app = await openAt("/auth/magic-link?email=twofactor%40example.com&returnTo=%2Ftodos");

    await openTheLink();

    await landsOn(app, "/auth/2fa");
    expect(app.params()).toEqual({ challenge: expect.stringMatching(/^mock\./u), returnTo: "/todos" });
  });

  it("says when the link no longer works", async () => {
    await openAt(`/auth/magic-link?token=${DEMO_EXPIRED_TOKEN}`);

    expect(await screen.findByText(AUTH_MESSAGES.linkExpired)).toBeOnTheScreen();
  });

  it("offers nothing it cannot do without the address, and leads back to sign in", async () => {
    const app = await openAt("/auth/magic-link");
    expect(screen.getByText("Open the link in the email we sent you to sign in.")).toBeOnTheScreen();
    expect(screen.queryByRole("button", { name: "Send it again" })).toBeNull();

    await press("Back to sign in");

    await landsOn(app, "/auth/login");
  });
});

describe("an emailed link opened by someone already signed in", () => {
  const signedInMessage =
    "You are signed in as alex@example.com. Opening this link signs you in with the account it was sent to.";

  /** The email of the account signed in on the phone now, or `null`. */
  async function signedInEmail(): Promise<string | null> {
    const session = await instantRuntime().gateway.getSession();
    return session === null ? null : session.user.email;
  }

  it.each([
    ["a magic link", "magic-link", "magicLink"],
    ["an address to verify", "verify-email", "verifyEmail"],
  ] satisfies readonly [string, string, "magicLink" | "verifyEmail"][])(
    "does not open %s until asked, and staying keeps the account and goes back",
    async (_name: string, path: string, purpose: "magicLink" | "verifyEmail") => {
      await signedInAlready("alex@example.com");
      const token = demoTokenFor(purpose, "other@example.com", Date.now(), "Other Person");
      const app = await openAt(`/auth/${path}?token=${encodeURIComponent(token)}&returnTo=%2Ftodos`);

      expect(screen.getByText(signedInMessage)).toBeOnTheScreen();
      expect(screen.queryByLabelText("Checking your link")).toBeNull();
      await press("Stay signed in as alex@example.com");

      await landsOn(app, "/todos");
      expect(await signedInEmail()).toBe("alex@example.com");
    },
  );

  it("opens the link on Continue, and signs in with the account it was sent to", async () => {
    await signedInAlready("alex@example.com");
    const token = demoTokenFor("magicLink", "other@example.com", Date.now(), undefined);
    const app = await openAt(`/auth/magic-link?token=${encodeURIComponent(token)}`);

    await press("Continue");

    await landsOn(app, "/");
    expect(await signedInEmail()).toBe("other@example.com");
  });

  it("asks for the code when the link's account has two-factor on", async () => {
    await signedInAlready("alex@example.com");
    const token = demoTokenFor("magicLink", "twofactor@example.com", Date.now(), undefined);
    const app = await openAt(`/auth/magic-link?token=${encodeURIComponent(token)}&returnTo=%2Ftodos`);

    await press("Continue");

    await landsOn(app, "/auth/2fa");
    expect(app.params()).toEqual({ challenge: expect.stringMatching(/^mock\./u), returnTo: "/todos" });
    expect(screen.getByLabelText("Six-digit code")).toBeOnTheScreen();
  });
});
