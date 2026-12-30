import { AUTH_MESSAGES } from "@repo/auth";
import { DEMO_EXPIRED_TOKEN } from "@repo/auth/mock";
import { fireEvent, screen, within } from "@testing-library/react-native";

import { DEMO_PASSWORD, focusedInputs, landsOn, openAt, type OpenedApp, press, type } from "./auth-screens";

/** Signs in as an account with two-factor on, which leads to the code. */
async function startSignIn(url = "/auth/login?returnTo=%2Ftodos", email = "twofactor@example.com"): Promise<OpenedApp> {
  const app = await openAt(url);
  await type("Email", email);
  await type("Password", DEMO_PASSWORD);
  await press("Sign in");
  expect(await screen.findByRole("header", { name: "Two-factor authentication" })).toBeOnTheScreen();
  return app;
}

/** Types `code` into the six boxes. */
async function enterCode(code: string): Promise<void> {
  await fireEvent.changeText(screen.getByTestId("two-factor-code"), code);
}

describe("the two-factor code", () => {
  it("sends itself once the sixth digit is typed, and returns to the page that asked for sign-in", async () => {
    const app = await startSignIn();

    await enterCode("123456");

    await landsOn(app, "/todos");
  });

  it("takes a pasted code with a space in it", async () => {
    const app = await startSignIn("/auth/login", "admin@example.com");

    await enterCode("123 456");

    await landsOn(app, "/");
  });

  it("names a wrong code under the boxes, and focuses them", async () => {
    await startSignIn();
    focusedInputs();

    await enterCode("000000");

    expect(await screen.findByText(AUTH_MESSAGES.invalidCode)).toBeOnTheScreen();
    expect(focusedInputs()).toEqual(["two-factor-code"]);
    await enterCode("00000");
    expect(screen.queryByText(AUTH_MESSAGES.invalidCode)).toBeNull();
  });

  it("asks for the code when Verify is pressed without one", async () => {
    await startSignIn();
    focusedInputs();

    await press("Verify");

    expect(await screen.findByText("Enter the 6-digit code")).toBeOnTheScreen();
    expect(focusedInputs()).toEqual(["two-factor-code"]);
  });

  it("says to sign in again once the challenge has expired", async () => {
    await openAt(`/auth/2fa?challenge=${DEMO_EXPIRED_TOKEN}`);

    await enterCode("123456");

    expect(await screen.findByRole("alert")).toHaveTextContent(AUTH_MESSAGES.challengeExpired);
  });

  it("gives the codes in the demo", async () => {
    await openAt("/auth/2fa?challenge=mock.any");

    expect(within(screen.getByTestId("demo-note")).getByText(/123456/u)).toBeOnTheScreen();
  });
});

describe("a backup code", () => {
  it("signs in instead of the app's code", async () => {
    const app = await startSignIn();

    await press("Use a backup code instead");
    expect(screen.getByText("Enter one of your backup codes.")).toBeOnTheScreen();
    await type("Backup code", "abcd-1234");
    await press("Verify");

    await landsOn(app, "/todos");
  });

  it("names a wrong or missing one, and sends from the keyboard", async () => {
    await startSignIn();
    await press("Use a backup code instead");
    focusedInputs();

    await press("Verify");
    expect(await screen.findByText("Enter a backup code such as ABCD-1234")).toBeOnTheScreen();
    expect(focusedInputs()).toEqual(["two-factor-backup-code"]);

    await type("Backup code", "WXYZ-0000");
    await fireEvent(screen.getByLabelText("Backup code"), "submitEditing");
    expect(await screen.findByText(AUTH_MESSAGES.invalidBackupCode)).toBeOnTheScreen();
    await type("Backup code", "WXYZ-000");
    expect(screen.queryByText(AUTH_MESSAGES.invalidBackupCode)).toBeNull();
  });

  it("says to sign in again once the challenge has expired, and goes back to the app's code", async () => {
    await openAt(`/auth/2fa?challenge=${DEMO_EXPIRED_TOKEN}`);
    await press("Use a backup code instead");

    await type("Backup code", "ABCD-1234");
    await press("Verify");
    expect(await screen.findByRole("alert")).toHaveTextContent(AUTH_MESSAGES.challengeExpired);

    await press("Use your authenticator app instead");
    expect(screen.getByLabelText("Six-digit code")).toBeOnTheScreen();
  });
});

describe("leaving the second step", () => {
  it("goes back to sign in, keeping the page to return to", async () => {
    const app = await startSignIn();

    await press("Back to sign in");

    await landsOn(app, "/auth/login");
    expect(app.params()).toEqual({ returnTo: "/todos" });
  });

  it("says to sign in again when opened without its challenge", async () => {
    const app = await openAt("/auth/2fa");

    expect(screen.getByRole("alert")).toHaveTextContent(AUTH_MESSAGES.challengeExpired);
    await press("Back to sign in");

    await landsOn(app, "/auth/login");
  });
});
