import { AuthUnavailableError, type DeleteAccountOutcome, type ProfileOutcome } from "@repo/auth";
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react-native";
import { renderRouter } from "expo-router/testing-library";
import * as SecureStore from "expo-secure-store";
import { Text } from "react-native";

import { DEMO_BANNER_MESSAGE } from "../../src/features/auth/forms/demo-banner";
import { SESSION_KEY } from "../../src/features/auth/infrastructure/secure-session-store";
import { stored } from "../expo-secure-store-fake";
import { focusedInputs } from "./auth-screens";
import type * as RuntimeCapture from "./runtime-capture";
import { currentRuntime, resetLaunches, signInBeforeLaunch } from "./runtime-capture";

jest.mock("../../src/features/auth/infrastructure/auth-runtime", () =>
  jest.requireActual<typeof RuntimeCapture>("./runtime-capture").capturingRuntimeModule(),
);

/** The sign-in screen, as far as these tests need it: that the guard got there. */
function SignInStandIn(): React.JSX.Element {
  return <Text>Sign in</Text>;
}

/** The app at `url`, with what the router says about where it is. */
async function open(url: string): Promise<Awaited<ReturnType<typeof renderRouter>>> {
  return renderRouter({ appDir: "./src/app", overrides: { "auth/login": SignInStandIn } }, { initialUrl: url });
}

/** Presses a button by its name. */
async function press(name: string): Promise<void> {
  await fireEvent.press(screen.getByRole("button", { name }));
}

/** Presses a button by its name inside the element with `testID`. */
async function pressIn(testID: string, name: string): Promise<void> {
  await fireEvent.press(within(screen.getByTestId(testID)).getByRole("button", { name }));
}

beforeEach(() => {
  resetLaunches();
});

describe("the account guard", () => {
  it.each(["/account", "/account/password", "/account/two-factor", "/account/passkeys"])(
    "sends a signed-out visitor of %s to sign in, set to come back",
    async (url) => {
      const app = await open(url);

      await waitFor((): void => expect(app.getPathname()).toBe("/auth/login"));
      expect(app.getSearchParams()).toEqual({ returnTo: url });
    },
  );

  it("shows the account to a person signed in on an earlier launch", async () => {
    await signInBeforeLaunch();

    const app = await open("/account");

    expect(await screen.findByTestId("profile-name")).toHaveDisplayValue("Alex Morgan");
    expect(screen.getByTestId("profile-email")).toHaveDisplayValue("alex@example.com");
    expect(app.getPathname()).toBe("/account");
  });

  it("shows that it is loading until the keychain has answered", async () => {
    jest.spyOn(SecureStore, "getItemAsync").mockReturnValueOnce(new Promise<string | null>((): void => undefined));

    const app = await open("/account");

    expect(screen.getByTestId("account-loading")).toBeOnTheScreen();
    expect(screen.getByLabelText("Loading your account")).toBeOnTheScreen();
    expect(app.getPathname()).toBe("/account");
  });
});

describe("the demo notice", () => {
  it.each([
    ["/account", "account"],
    ["/account/password", "change-password"],
    ["/account/two-factor", "two-factor"],
    ["/account/passkeys", "passkeys"],
  ])("is on %s, under its title, while the mock signs in", async (url, testID) => {
    await signInBeforeLaunch();

    await open(url);

    const page = await screen.findByTestId(testID);
    expect(within(page).getByTestId("demo-banner")).toHaveTextContent(DEMO_BANNER_MESSAGE);
  });
});

describe("the profile", () => {
  it("saves a new name and says so", async () => {
    await signInBeforeLaunch();
    await open("/account");

    await fireEvent.changeText(await screen.findByTestId("profile-name"), "Alex Rivera");
    await press("Save changes");

    expect(await screen.findByText("Your profile is saved.")).toBeOnTheScreen();
    expect(screen.getByTestId("profile-name")).toHaveDisplayValue("Alex Rivera");
  });

  it("moves from the name to the address with the keyboard's Next", async () => {
    await signInBeforeLaunch();
    await open("/account");
    const name = await screen.findByTestId("profile-name");
    focusedInputs();

    await fireEvent(name, "submitEditing");

    expect(focusedInputs()).toEqual(["profile-email"]);
  });

  it("keeps the address in use until the new one is verified", async () => {
    await signInBeforeLaunch();
    await open("/account");

    await fireEvent.changeText(await screen.findByTestId("profile-email"), "alex.new@example.com");
    await press("Save changes");

    expect(
      await screen.findByText("We sent a link to alex.new@example.com. Your email address changes when you open it."),
    ).toBeOnTheScreen();
    expect(screen.getByTestId("profile-email")).toHaveDisplayValue("alex@example.com");
  });

  it("says what is wrong beside the field, and keeps what was typed", async () => {
    await signInBeforeLaunch();
    await open("/account");

    await fireEvent.changeText(await screen.findByTestId("profile-email"), "not an email");
    await press("Save changes");

    expect(await screen.findByText("Enter an email address such as name@example.com")).toBeOnTheScreen();
    expect(screen.getByTestId("profile-email")).toHaveDisplayValue("not an email");
  });

  it("says above the form when the server cannot be reached", async () => {
    await signInBeforeLaunch();
    await open("/account");
    await screen.findByTestId("profile-name");
    jest.spyOn(currentRuntime().gateway, "updateProfile").mockRejectedValueOnce(new AuthUnavailableError());

    await press("Save changes");

    expect(await screen.findByText("We could not reach the server. Check your connection and try again.")).toBeOnTheScreen();
    await fireEvent.changeText(screen.getByTestId("profile-name"), "Alex Rivera");
    expect(screen.getByText("We could not reach the server. Check your connection and try again.")).toBeOnTheScreen();
  });
});

describe("the profile, sent twice", () => {
  it("is saved once, when the keyboard's Done follows a press", async () => {
    await signInBeforeLaunch();
    await open("/account");
    await screen.findByTestId("profile-name");
    const saving = jest
      .spyOn(currentRuntime().gateway, "updateProfile")
      .mockReturnValue(new Promise<ProfileOutcome>((): void => undefined));

    await press("Save changes");
    await fireEvent(screen.getByTestId("profile-email"), "submitEditing");

    expect(saving).toHaveBeenCalledTimes(1);
  });
});

describe("the security rows", () => {
  it.each([
    ["Password", "/account/password"],
    ["Two-factor authentication, Off", "/account/two-factor"],
    ["Passkeys", "/account/passkeys"],
  ])("open %s", async (name, pathname) => {
    await signInBeforeLaunch();
    const app = await open("/account");
    await screen.findByTestId("security");

    await fireEvent.press(within(screen.getByTestId("security")).getByRole("button", { name: new RegExp(`^${name}`, "u") }));

    await waitFor((): void => expect(app.getPathname()).toBe(pathname));
  });
});

describe("signing out", () => {
  it("ends the session on this phone, and the guard sends the person to sign in", async () => {
    await signInBeforeLaunch();
    const app = await open("/account");
    await screen.findByTestId("account");

    await press("Sign out");

    await waitFor((): void => expect(app.getPathname()).toBe("/auth/login"));
    expect(app.getSearchParams()).toEqual({ returnTo: "/account" });
    expect(await screen.findByText("You are signed out.")).toBeOnTheScreen();
    expect(stored(SESSION_KEY)).toBeUndefined();
  });

  it("asks before signing out everywhere", async () => {
    await signInBeforeLaunch();
    const app = await open("/account");
    await screen.findByTestId("account");

    await press("Sign out everywhere");
    await pressIn("sign-out-everywhere-dialog", "Cancel");
    expect(stored(SESSION_KEY)).toBeDefined();
    await press("Sign out everywhere");
    await pressIn("sign-out-everywhere-dialog", "Sign out everywhere");

    await waitFor((): void => expect(app.getPathname()).toBe("/auth/login"));
    expect(await screen.findByText("You are signed out on every device.")).toBeOnTheScreen();
  });

  it("stays signed in, and says so, when the server cannot be reached", async () => {
    await signInBeforeLaunch();
    const app = await open("/account");
    await screen.findByTestId("account");
    jest.spyOn(currentRuntime().gateway, "signOutEverywhere").mockRejectedValueOnce(new AuthUnavailableError());
    await press("Sign out everywhere");

    await pressIn("sign-out-everywhere-dialog", "Sign out everywhere");

    expect(await screen.findByText("We could not reach the server. Check your connection and try again.")).toBeOnTheScreen();
    expect(app.getPathname()).toBe("/account");
  });
});

describe("deleting the account", () => {
  it("asks for the password, says when it is wrong, and deletes with the right one", async () => {
    await signInBeforeLaunch();
    const app = await open("/account");
    await screen.findByTestId("account");
    await press("Delete account");
    const dialog = screen.getByTestId("delete-account-dialog");
    expect(within(dialog).getByRole("button", { name: "Delete account" })).toBeDisabled();

    await fireEvent.changeText(screen.getByTestId("delete-account-password"), "wrong password");
    await pressIn("delete-account-dialog", "Delete account");
    expect(await screen.findByText("That password is incorrect.")).toBeOnTheScreen();
    await fireEvent.changeText(screen.getByTestId("delete-account-password"), "Correct-horse-battery-7");
    expect(screen.queryByText("That password is incorrect.")).toBeNull();
    await pressIn("delete-account-dialog", "Delete account");

    await waitFor((): void => expect(app.getPathname()).toBe("/auth/login"));
    expect(await screen.findByText("Your account is deleted.")).toBeOnTheScreen();
  });

  it("forgets the typed password when the person keeps the account", async () => {
    await signInBeforeLaunch();
    await open("/account");
    await screen.findByTestId("account");
    await press("Delete account");
    await fireEvent.changeText(screen.getByTestId("delete-account-password"), "something");

    await pressIn("delete-account-dialog", "Keep my account");
    await press("Delete account");

    expect(screen.getByTestId("delete-account-password")).toHaveDisplayValue("");
  });

  it("checks the password against the schema before asking the server", async () => {
    await signInBeforeLaunch();
    await open("/account");
    await screen.findByTestId("account");
    const deleteAccount = jest.spyOn(currentRuntime().gateway, "deleteAccount");
    await press("Delete account");
    await fireEvent.changeText(screen.getByTestId("delete-account-password"), "x".repeat(129));

    await pressIn("delete-account-dialog", "Delete account");

    expect(await screen.findByText("Use at most 128 characters")).toBeOnTheScreen();
    expect(deleteAccount).not.toHaveBeenCalled();
  });

  it("deletes once when it is confirmed twice at once", async () => {
    await signInBeforeLaunch();
    const app = await open("/account");
    await screen.findByTestId("account");
    const { gateway } = currentRuntime();
    const deleteForReal = gateway.deleteAccount.bind(gateway);
    let answer = (): void => undefined;
    // The first request waits until the test answers it, so the second confirmation comes while it is out.
    const deleteAccount = jest.spyOn(gateway, "deleteAccount").mockImplementation(
      async (input): Promise<DeleteAccountOutcome> =>
        new Promise<DeleteAccountOutcome>((resolve, reject): void => {
          answer = (): void => void deleteForReal(input).then(resolve, reject);
        }),
    );
    await press("Delete account");
    await fireEvent.changeText(screen.getByTestId("delete-account-password"), "Correct-horse-battery-7");

    await pressIn("delete-account-dialog", "Delete account");
    await fireEvent(screen.getByTestId("delete-account-password"), "submitEditing");
    await act(async (): Promise<void> => answer());

    await waitFor((): void => expect(app.getPathname()).toBe("/auth/login"));
    expect(deleteAccount).toHaveBeenCalledTimes(1);
  });

  it("shows in the dialog that the server cannot be reached", async () => {
    await signInBeforeLaunch();
    await open("/account");
    await screen.findByTestId("account");
    jest.spyOn(currentRuntime().gateway, "deleteAccount").mockRejectedValueOnce(new AuthUnavailableError());
    await press("Delete account");
    await fireEvent.changeText(screen.getByTestId("delete-account-password"), "Correct-horse-battery-7");

    await pressIn("delete-account-dialog", "Delete account");

    expect(
      await within(screen.getByTestId("delete-account-dialog")).findByText(
        "We could not reach the server. Check your connection and try again.",
      ),
    ).toBeOnTheScreen();
  });
});
