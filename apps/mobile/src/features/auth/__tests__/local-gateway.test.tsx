// The app as it ships until #41: its own composition root, with the local gateway behind the screens, not the fake
// that jest.setup.ts puts in its place. Whatever email and password are typed sign in, and the session is kept in the
// phone's secure storage (the fake keychain here).

import { AUTH_MESSAGES } from "@repo/auth";
import { act, fireEvent, screen } from "@testing-library/react-native";
import { router } from "expo-router";

import { landsOn, openAt, press, STRONG_PASSWORD, type } from "../../../../test/auth/auth-screens";
import { stored } from "../../../../test/expo-secure-store-fake";
import { SESSION_KEY } from "../infrastructure/secure-session-store";

jest.unmock("../infrastructure/auth-runtime");

/** An address nobody chose in advance, as someone trying the app would type it. */
const EMAIL = `someone.${Date.now().toString(36)}@example.com`;

describe("the app as it ships", () => {
  it("signs in whatever email and password are typed, opens the account, and signs out", async () => {
    const app = await openAt("/auth/login?returnTo=%2Faccount");
    await type("Email", EMAIL);
    await type("Password", STRONG_PASSWORD);

    await press("Sign in");

    await landsOn(app, "/account");
    expect(await screen.findByTestId("profile-email")).toHaveDisplayValue(EMAIL);
    expect(screen.getByTestId("profile-name")).toHaveDisplayValue(EMAIL.slice(0, EMAIL.indexOf("@")));
    expect(stored(SESSION_KEY)).toContain(EMAIL);

    await press("Sign out");
    await landsOn(app, "/auth/login");
    await act((): void => router.push("/account"));
    await landsOn(app, "/auth/login");
  });

  it("keeps the name typed when registering, and leads to the email it would send", async () => {
    const app = await openAt("/auth/register");
    await type("Full name", "Sam Lee");
    await type("Email", EMAIL);
    await type("Password", STRONG_PASSWORD);
    await fireEvent.press(screen.getByRole("checkbox", { name: "I accept the terms and privacy policy" }));

    await press("Create account");

    await landsOn(app, "/auth/verify-email");
    expect(stored(SESSION_KEY)).toContain("Sam Lee");
  });

  it("asks for an email first when a passkey is used on a phone where none was added", async () => {
    await openAt("/auth/login");

    await press("Passkey");

    expect(await screen.findByRole("alert")).toHaveTextContent(AUTH_MESSAGES.passkeyNotLinked);
  });

  it("finds no account behind an emailed link on a phone where nobody typed an email", async () => {
    await openAt("/auth/magic-link?token=abc");

    expect(await screen.findByText(AUTH_MESSAGES.linkExpired, { exact: false })).toBeOnTheScreen();
  });
});
