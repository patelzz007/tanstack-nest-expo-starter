// The app as it ships until #41: its own composition root, with the unconnected gateway behind the screens, not the
// fake that jest.setup.ts puts in its place. Nobody is signed in, and each form says that sign-in is not connected yet,
// keeping what was typed.

import { AUTH_MESSAGES } from "@repo/auth";
import { fireEvent, screen } from "@testing-library/react-native";

import { landsOn, openAt, press, STRONG_PASSWORD, type } from "./auth-screens";

jest.unmock("../../src/features/auth/infrastructure/auth-runtime");

describe("the app before sign-in is connected", () => {
  it("says so when signing in, and keeps the address", async () => {
    await openAt("/auth/login");
    await type("Email", "alex@example.com");
    await type("Password", STRONG_PASSWORD);

    await press("Sign in");

    expect(await screen.findByRole("alert")).toHaveTextContent(AUTH_MESSAGES.notConnected);
    expect(screen.getByLabelText("Email")).toHaveDisplayValue("alex@example.com");
  });

  it("says so when registering", async () => {
    await openAt("/auth/register");
    await type("Full name", "Alex Morgan");
    await type("Email", "alex@example.com");
    await type("Password", STRONG_PASSWORD);
    await fireEvent.press(screen.getByRole("checkbox", { name: "I accept the terms and privacy policy" }));

    await press("Create account");

    expect(await screen.findByRole("alert")).toHaveTextContent(AUTH_MESSAGES.notConnected);
  });

  it("says so when asking for a reset link", async () => {
    await openAt("/auth/forgot-password");
    await type("Email", "alex@example.com");

    await press("Send reset link");

    expect(await screen.findByRole("alert")).toHaveTextContent(AUTH_MESSAGES.notConnected);
  });

  it("says so when an emailed link is opened", async () => {
    await openAt("/auth/magic-link?token=abc");

    expect(await screen.findByText(AUTH_MESSAGES.notConnected)).toBeOnTheScreen();
  });

  it("leads from the account to sign in, since nobody is signed in", async () => {
    const app = await openAt("/account");

    await landsOn(app, "/auth/login");
  });
});
