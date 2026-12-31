import { AuthUnavailableError, type ChangePasswordOutcome } from "@repo/auth";
import type { Passkey } from "@repo/contracts";
import { KEYBOARD_GAP } from "@repo/ui-native/components/auth-sheet";
import { fireEvent, screen, waitFor, within } from "@testing-library/react-native";
import { renderRouter } from "expo-router/testing-library";
import { Text } from "react-native";

import { focusedInputs } from "../../../../test/auth/auth-screens";
import type * as RuntimeCapture from "../../../../test/auth/runtime-capture";
import { currentRuntime, resetLaunches, signInBeforeLaunch } from "../../../../test/auth/runtime-capture";
import { createSecureSessionStore } from "../infrastructure/secure-session-store";

jest.mock("../infrastructure/auth-runtime", () =>
  jest.requireActual<typeof RuntimeCapture>("../../../../test/auth/runtime-capture").capturingRuntimeModule(),
);

/** Whether the next copy is refused by the clipboard. */
let mockRefuseCopy = false;
const mockCopied: string[] = [];

jest.mock("expo-clipboard", (): { readonly setStringAsync: (text: string) => Promise<boolean> } => ({
  setStringAsync: async (text: string): Promise<boolean> => {
    if (mockRefuseCopy) throw new Error("The clipboard is busy");
    mockCopied.push(text);
    return true;
  },
}));

const UNAVAILABLE = "We could not reach the server. Check your connection and try again.";

/** The sign-in screen, as far as these tests need it. */
function SignInStandIn(): React.JSX.Element {
  return <Text>Sign in</Text>;
}

/** The app at `url`, signed in as Alex. */
async function openSignedIn(url: string): Promise<Awaited<ReturnType<typeof renderRouter>>> {
  await signInBeforeLaunch();
  return renderRouter({ appDir: "./src/app", overrides: { "auth/login": SignInStandIn } }, { initialUrl: url });
}

/** Presses a button by its name. */
async function press(name: string): Promise<void> {
  await fireEvent.press(screen.getByRole("button", { name }));
}

/** Types into the input with `testID`. */
async function type(testID: string, text: string): Promise<void> {
  await fireEvent.changeText(screen.getByTestId(testID), text);
}

beforeEach(() => {
  resetLaunches();
  mockRefuseCopy = false;
  mockCopied.length = 0;
});

describe("changing the password", () => {
  const NEW_PASSWORD = "A-new-password-that-is-long-9";

  it("says what is missing, beside each field", async () => {
    await openSignedIn("/account/password");
    await screen.findByTestId("change-password");

    await press("Change password");

    expect(await screen.findAllByText("Enter your password")).not.toHaveLength(0);
  });

  it("lists the rules of a new password before anything is typed, without a meter", async () => {
    await openSignedIn("/account/password");
    await screen.findByTestId("change-password");

    for (const rule of ["At least 15 characters", "Upper and lower case letters", "A number", "A symbol"]) {
      expect(screen.getByLabelText(`Not yet: ${rule}`)).toBeOnTheScreen();
    }
    expect(screen.queryByRole("progressbar")).toBeNull();
  });

  it("shows how strong the new password is as it is typed", async () => {
    await openSignedIn("/account/password");
    await screen.findByTestId("change-password");

    await type("change-password-password", NEW_PASSWORD);

    expect(screen.getByRole("progressbar", { name: "Strength: Strong" })).toBeOnTheScreen();
    expect(screen.getByLabelText("Done: A symbol")).toBeOnTheScreen();
  });

  it("moves to the next field with the keyboard's Next, and changes it from the last", async () => {
    const app = await openSignedIn("/account/password");
    await screen.findByTestId("change-password");
    focusedInputs();

    await type("change-password-currentPassword", "Fake-gateway-passphrase-9");
    await fireEvent(screen.getByTestId("change-password-currentPassword"), "submitEditing");
    expect(focusedInputs()).toEqual(["change-password-password"]);
    await type("change-password-password", NEW_PASSWORD);
    await fireEvent(screen.getByTestId("change-password-password"), "submitEditing");
    expect(focusedInputs()).toEqual(["change-password-confirmPassword"]);
    await type("change-password-confirmPassword", NEW_PASSWORD);
    await fireEvent(screen.getByTestId("change-password-confirmPassword"), "submitEditing");

    expect(await screen.findByText("Your password is changed.")).toBeOnTheScreen();
    await waitFor((): void => expect(app.getPathname()).toBe("/account"));
  });

  it("says when the current password is wrong", async () => {
    await openSignedIn("/account/password");
    await screen.findByTestId("change-password");
    await type("change-password-currentPassword", "Not-the-password-1");
    await type("change-password-password", NEW_PASSWORD);
    await type("change-password-confirmPassword", NEW_PASSWORD);

    await press("Change password");

    expect(await screen.findByText("Your current password is incorrect.")).toBeOnTheScreen();
    await type("change-password-currentPassword", "Fake-gateway-passphrase-9");
    expect(screen.queryByText("Your current password is incorrect.")).toBeNull();
  });

  it("changes it, says so, and goes back to the account", async () => {
    const app = await openSignedIn("/account/password");
    await screen.findByTestId("change-password");
    await type("change-password-currentPassword", "Fake-gateway-passphrase-9");
    await type("change-password-password", NEW_PASSWORD);
    await type("change-password-confirmPassword", NEW_PASSWORD);

    await fireEvent(screen.getByTestId("change-password-confirmPassword"), "submitEditing");

    expect(await screen.findByText("Your password is changed.")).toBeOnTheScreen();
    await waitFor((): void => expect(app.getPathname()).toBe("/account"));
  });

  it("sends once, when the keyboard's Done follows a press", async () => {
    await openSignedIn("/account/password");
    await screen.findByTestId("change-password");
    const changing = jest
      .spyOn(currentRuntime().gateway, "changePassword")
      .mockReturnValue(new Promise<ChangePasswordOutcome>((): void => undefined));
    await type("change-password-currentPassword", "Fake-gateway-passphrase-9");
    await type("change-password-password", NEW_PASSWORD);
    await type("change-password-confirmPassword", NEW_PASSWORD);

    await press("Change password");
    await fireEvent(screen.getByTestId("change-password-confirmPassword"), "submitEditing");

    expect(changing).toHaveBeenCalledTimes(1);
  });

  it("says above the form when the server cannot be reached", async () => {
    await openSignedIn("/account/password");
    await screen.findByTestId("change-password");
    jest.spyOn(currentRuntime().gateway, "changePassword").mockRejectedValueOnce(new AuthUnavailableError());
    await type("change-password-currentPassword", "Fake-gateway-passphrase-9");
    await type("change-password-password", NEW_PASSWORD);
    await type("change-password-confirmPassword", NEW_PASSWORD);

    await press("Change password");

    expect(await screen.findByText(UNAVAILABLE)).toBeOnTheScreen();
  });
});

describe("the keyboard on the account screens", () => {
  it.each([
    ["/account", "account"],
    ["/account/password", "change-password"],
    ["/account/two-factor", "two-factor"],
  ])("does not cover the field typed in on %s: the screen scrolls it above the keyboard", async (url, testID) => {
    await openSignedIn(url);

    const content = await screen.findByTestId(`${testID}-content`);

    expect(content).toHaveProp("bottomOffset", KEYBOARD_GAP);
  });
});

describe("two-factor authentication", () => {
  /** Opens the screen and sets two-factor up, up to the backup codes. */
  async function turnOn(): Promise<void> {
    await openSignedIn("/account/two-factor");
    await press("Set up two-factor");
    await screen.findByTestId("two-factor-setup");
    await type("two-factor-setup-code", "123456");
    await screen.findByTestId("backup-codes");
  }

  it("says whether it is on in a line of its own, under the title that may wrap", async () => {
    await openSignedIn("/account/two-factor");

    const status = await screen.findByLabelText("Two-factor authentication is off");
    expect(within(status).getByText("Off")).toBeOnTheScreen();
    const titleRow = screen.getByRole("header", { name: "Two-factor authentication" }).parent;
    expect(titleRow).not.toBeNull();
    expect(titleRow === null ? null : within(titleRow).queryByText("Off")).toBeNull();
  });

  it("is off at first, and sets up with a QR code, the key and a first code", async () => {
    await openSignedIn("/account/two-factor");
    expect(await screen.findByText("Off")).toBeOnTheScreen();

    await press("Set up two-factor");

    expect(await screen.findByLabelText("QR code for your authenticator app")).toBeOnTheScreen();
    expect(screen.getByTestId("two-factor-secret")).toHaveTextContent("JBSWY3DPEHPK3PXP");
    await press("Copy key");
    expect(await screen.findByText("Key copied.")).toBeOnTheScreen();
    expect(mockCopied).toEqual(["JBSWY3DPEHPK3PXP"]);
  });

  it("checks the code before it is sent, and says when the app's code is wrong", async () => {
    await openSignedIn("/account/two-factor");
    await press("Set up two-factor");
    await screen.findByTestId("two-factor-setup");

    await type("two-factor-setup-code", "12");
    await press("Turn on");
    expect(await screen.findByText("Enter the 6-digit code")).toBeOnTheScreen();
    await type("two-factor-setup-code", "000000");

    expect(await screen.findByText("That code is not right. Check your authenticator app and try again.")).toBeOnTheScreen();
  });

  it("shows the backup codes once, to copy, then the settings of two-factor that is on", async () => {
    await turnOn();

    expect(screen.getByLabelText("Two-factor authentication is on")).toBeOnTheScreen();
    expect(screen.getByText("ABCD-1234")).toBeOnTheScreen();
    await press("Copy codes");
    expect(await screen.findByText("Backup codes copied.")).toBeOnTheScreen();
    expect(mockCopied.at(0)).toMatch(/^ABCD-1234\n/u);
    await press("I have saved them");

    expect(screen.queryByTestId("backup-codes")).toBeNull();
    expect(screen.getByRole("button", { name: "Get new backup codes" })).toBeOnTheScreen();
  });

  it("says when the clipboard refuses", async () => {
    await turnOn();
    mockRefuseCopy = true;

    await press("Copy codes");

    expect(await screen.findByText("Copying did not work. Select the text and copy it instead.")).toBeOnTheScreen();
  });

  it("gives new backup codes", async () => {
    await turnOn();
    await press("I have saved them");

    await press("Get new backup codes");

    expect(await screen.findByText("You have new backup codes. The old ones no longer work.")).toBeOnTheScreen();
    expect(screen.getByTestId("backup-codes")).toBeOnTheScreen();
  });

  it("turns off with a current code", async () => {
    await turnOn();
    await press("I have saved them");
    await type("two-factor-disable-code", "1");
    await press("Turn off");
    expect(await screen.findByText("Enter the 6-digit code")).toBeOnTheScreen();

    await type("two-factor-disable-code", "000000");
    expect(await screen.findByText("That code is not right. Check your authenticator app and try again.")).toBeOnTheScreen();
    // The last digit sends the code, as the setup's does.
    await type("two-factor-disable-code", "123456");

    expect(await screen.findByText("Two-factor authentication is off.")).toBeOnTheScreen();
    expect(screen.getByText("Off")).toBeOnTheScreen();
  });

  it("says above the code when the server cannot be reached", async () => {
    await openSignedIn("/account/two-factor");
    await press("Set up two-factor");
    await screen.findByTestId("two-factor-setup");
    jest.spyOn(currentRuntime().gateway, "confirmTwoFactorSetup").mockRejectedValueOnce(new AuthUnavailableError());

    await type("two-factor-setup-code", "123456");

    expect(await within(screen.getByTestId("two-factor-setup")).findByText(UNAVAILABLE)).toBeOnTheScreen();
  });

  it("says above the code to turn off when the server cannot be reached", async () => {
    await turnOn();
    await press("I have saved them");
    jest.spyOn(currentRuntime().gateway, "disableTwoFactor").mockRejectedValueOnce(new AuthUnavailableError());

    await type("two-factor-disable-code", "123456");

    expect(await screen.findByText(UNAVAILABLE)).toBeOnTheScreen();
    expect(screen.getByText("On")).toBeOnTheScreen();
  });

  it("says so when the setup cannot start", async () => {
    await openSignedIn("/account/two-factor");
    await screen.findByTestId("two-factor");
    jest.spyOn(currentRuntime().gateway, "startTwoFactorSetup").mockRejectedValueOnce(new AuthUnavailableError());

    await press("Set up two-factor");

    expect(await screen.findByText(UNAVAILABLE)).toBeOnTheScreen();
    expect(screen.queryByTestId("two-factor-setup")).toBeNull();
  });
});

describe("passkeys", () => {
  it("has none at first, adds one and removes it after asking", async () => {
    await openSignedIn("/account/passkeys");
    expect(await screen.findByText("No passkeys yet")).toBeOnTheScreen();

    await press("Add a passkey");
    expect(await screen.findByText("Passkey added.")).toBeOnTheScreen();
    expect(await screen.findByText("Passkey on this device")).toBeOnTheScreen();
    expect(screen.getByText(/never used$/u)).toBeOnTheScreen();

    await press("Remove Passkey on this device");
    await fireEvent.press(within(screen.getByTestId("remove-passkey-dialog")).getByRole("button", { name: "Keep it" }));
    expect(screen.getByText("Passkey on this device")).toBeOnTheScreen();
    await press("Remove Passkey on this device");
    await fireEvent.press(within(screen.getByTestId("remove-passkey-dialog")).getByRole("button", { name: "Remove passkey" }));

    expect(await screen.findByText("Passkey removed.")).toBeOnTheScreen();
    expect(await screen.findByText("No passkeys yet")).toBeOnTheScreen();
  });

  it("says when each was last used", async () => {
    const used: Passkey = {
      id: "used",
      name: "Work laptop",
      createdAt: Date.UTC(2027, 0, 3, 12),
      lastUsedAt: Date.UTC(2027, 0, 5, 12),
    };
    await openSignedIn("/account/passkeys");
    await screen.findByText("No passkeys yet");
    jest.spyOn(currentRuntime().gateway, "listPasskeys").mockResolvedValueOnce([used]);

    await press("Add a passkey");

    expect(await screen.findByText("Added Jan 3, 2027 · last used Jan 5, 2027")).toBeOnTheScreen();
  });

  it("offers to try again when the list cannot be read", async () => {
    await openSignedIn("/account");
    await screen.findByTestId("account");
    jest.spyOn(currentRuntime().gateway, "listPasskeys").mockRejectedValueOnce(new AuthUnavailableError());

    await fireEvent.press(within(screen.getByTestId("security")).getByRole("button", { name: /^Passkeys/u }));

    expect(await screen.findByText(UNAVAILABLE)).toBeOnTheScreen();
    await press("Try again");
    expect(await screen.findByText("No passkeys yet")).toBeOnTheScreen();
  });

  it("sends the person to sign in when the session ended meanwhile", async () => {
    const app = await openSignedIn("/account/passkeys");
    await screen.findByText("No passkeys yet");
    await createSecureSessionStore().clear();

    await press("Add a passkey");

    expect(await screen.findByText("Your session has ended. Sign in again.")).toBeOnTheScreen();
    await waitFor((): void => expect(app.getPathname()).toBe("/auth/login"));
    expect(app.getSearchParams()).toEqual({ returnTo: "/account/passkeys" });
  });

  it("sends the person to sign in when the list finds the session ended", async () => {
    const app = await openSignedIn("/account");
    await screen.findByTestId("account");
    await createSecureSessionStore().clear();

    await fireEvent.press(within(screen.getByTestId("security")).getByRole("button", { name: /^Passkeys/u }));

    await waitFor((): void => expect(app.getPathname()).toBe("/auth/login"));
    expect(app.getSearchParams()).toEqual({ returnTo: "/account/passkeys" });
  });
});
