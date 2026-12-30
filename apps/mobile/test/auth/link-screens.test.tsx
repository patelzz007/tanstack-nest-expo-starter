import { AUTH_MESSAGES } from "@repo/auth";
import { DEMO_EXPIRED_TOKEN } from "@repo/auth/mock";
import { fireEvent, screen, within } from "@testing-library/react-native";

import { AUTH_STAND_INS, DEMO_PASSWORD, landsOn, openAt, press, STRONG_PASSWORD, type } from "./auth-screens";

/** Presses "Open the link" in the demo note. */
async function openTheLink(): Promise<void> {
  await fireEvent.press(within(screen.getByTestId("demo-note")).getByRole("button", { name: "Open the link" }));
}

describe("verifying an address", () => {
  it("follows registering: sends the link again, then the link signs in and returns to the page", async () => {
    const app = await openAt("/auth/register?returnTo=%2Ftodos", AUTH_STAND_INS);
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

  it("follows signing in with an address not verified yet", async () => {
    await openAt("/auth/login", AUTH_STAND_INS);
    await type("Email", "unverified@example.com");
    await type("Password", DEMO_PASSWORD);
    await press("Sign in");

    expect(await screen.findByText(AUTH_MESSAGES.emailNotVerified("unverified@example.com"))).toBeOnTheScreen();
  });

  it("says when to try again", async () => {
    await openAt("/auth/verify-email?email=limited%40example.com", AUTH_STAND_INS);

    await press("Send it again");

    expect(await screen.findByRole("alert")).toHaveTextContent(AUTH_MESSAGES.tooManyAttempts(15 * 60_000));
  });

  it("offers nothing it cannot do without the address", async () => {
    await openAt("/auth/verify-email?email=not-an-email", AUTH_STAND_INS);

    expect(screen.getByText("Open the link in the email we sent you to verify your address.")).toBeOnTheScreen();
    expect(screen.queryByRole("button", { name: "Send it again" })).toBeNull();
    expect(within(screen.getByTestId("demo-note")).queryByRole("button", { name: "Open the link" })).toBeNull();
  });

  it("starts over on register", async () => {
    const app = await openAt("/auth/verify-email?email=new%40example.com", AUTH_STAND_INS);

    await press("Start over");

    await landsOn(app, "/auth/register");
  });

  it("says when the link no longer works, and leads back to sign in", async () => {
    const app = await openAt(`/auth/verify-email?token=${DEMO_EXPIRED_TOKEN}`, AUTH_STAND_INS);

    expect(await screen.findByRole("header", { name: "This link no longer works" })).toBeOnTheScreen();
    await press("Back to sign in");

    await landsOn(app, "/auth/login");
  });
});

describe("signing in with an emailed link", () => {
  it("is asked for on sign-in, sent again, and signs in", async () => {
    const app = await openAt("/auth/login", AUTH_STAND_INS);
    await type("Email", "alex@example.com");
    await press("Email a link");

    expect(await screen.findByText(AUTH_MESSAGES.magicLinkSent("alex@example.com"))).toBeOnTheScreen();
    await press("Send it again");
    expect(await screen.findByRole("summary")).toHaveTextContent(AUTH_MESSAGES.magicLinkSent("alex@example.com"));

    await openTheLink();
    await landsOn(app, "/");
  });

  it("asks for the code of an account with two-factor on, carrying the page to return to", async () => {
    const app = await openAt("/auth/magic-link?email=twofactor%40example.com&returnTo=%2Ftodos", AUTH_STAND_INS);

    await openTheLink();

    await landsOn(app, "/auth/2fa");
    expect(app.params()).toEqual({ challenge: expect.stringMatching(/^mock\./u), returnTo: "/todos" });
  });

  it("says when the link no longer works", async () => {
    await openAt(`/auth/magic-link?token=${DEMO_EXPIRED_TOKEN}`, AUTH_STAND_INS);

    expect(await screen.findByText(AUTH_MESSAGES.linkExpired)).toBeOnTheScreen();
  });

  it("offers nothing it cannot do without the address, and leads back to sign in", async () => {
    const app = await openAt("/auth/magic-link", AUTH_STAND_INS);
    expect(screen.getByText("Open the link in the email we sent you to sign in.")).toBeOnTheScreen();
    expect(screen.queryByRole("button", { name: "Send it again" })).toBeNull();

    await press("Back to sign in");

    await landsOn(app, "/auth/login");
  });
});
