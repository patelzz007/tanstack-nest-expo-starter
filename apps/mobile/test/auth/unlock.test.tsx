import { TEST_PASSWORD } from "@repo/auth/testing";
import { act, fireEvent, screen, waitFor } from "@testing-library/react-native";
import * as LocalAuthentication from "expo-local-authentication";
import { router } from "expo-router";
import { renderRouter } from "expo-router/testing-library";
import * as SecureStore from "expo-secure-store";
import { AppState, type AppStateStatus, Text } from "react-native";

import { useSignInCommands } from "../../src/features/auth/application/auth-commands";
import { useUnlock } from "../../src/features/auth/application/auth-queries";
import { useBiometricAvailability } from "../../src/features/auth/application/auth-queries";
import { ENABLE_MESSAGES, UNLOCK_MESSAGES, useUnlockCommands } from "../../src/features/auth/application/unlock-commands";
import { UNLOCK_SETTING_KEY } from "../../src/features/auth/infrastructure/biometric-authenticator";
import { SESSION_KEY } from "../../src/features/auth/infrastructure/secure-session-store";
import { answerNext, prompts, setHardware } from "../expo-local-authentication-fake";
import { failNext, store, stored } from "../expo-secure-store-fake";
import { renderAuthHook } from "./auth-harness";
import type * as RuntimeCapture from "./runtime-capture";
import { resetLaunches, signInBeforeLaunch } from "./runtime-capture";

jest.mock("../../src/features/auth/infrastructure/auth-runtime", () =>
  jest.requireActual<typeof RuntimeCapture>("./runtime-capture").capturingRuntimeModule(),
);

/** The sign-in screen, as far as these tests need it: that the guard got there. */
function SignInStandIn(): React.JSX.Element {
  return <Text>Sign in</Text>;
}

/** The app at `url`. */
async function open(url: string): Promise<Awaited<ReturnType<typeof renderRouter>>> {
  return renderRouter({ appDir: "./src/app", overrides: { "auth/login": SignInStandIn } }, { initialUrl: url });
}

/** Presses a button by its name. */
async function press(name: string): Promise<void> {
  await fireEvent.press(screen.getByRole("button", { name }));
}

/** Signed in on an earlier launch, with unlock turned on then. */
async function lockedBeforeLaunch(): Promise<void> {
  await signInBeforeLaunch();
  store(UNLOCK_SETTING_KEY, "on");
}

/** Keeps the keychain from ever answering about the setting, while it still answers about the session. */
function holdSettingRead(): void {
  const read = SecureStore.getItemAsync;
  jest
    .spyOn(SecureStore, "getItemAsync")
    .mockImplementation(async (key: string): Promise<string | null> =>
      key === UNLOCK_SETTING_KEY ? new Promise((): void => undefined) : read(key),
    );
}

/** Takes React Native's AppState over, and returns how to move the app: every listener hears each move. */
function movableApp(): (status: AppStateStatus) => Promise<void> {
  const listeners = new Set<(status: AppStateStatus) => void>();
  jest.spyOn(AppState, "addEventListener").mockImplementation((_type, listener) => {
    listeners.add(listener);
    return { remove: (): void => void listeners.delete(listener) };
  });
  return async (status: AppStateStatus): Promise<void> =>
    act((): void => {
      for (const listener of listeners) listener(status);
    });
}

/** The setting's switch. */
function unlockSwitch(): ReturnType<typeof screen.getByTestId> {
  return screen.getByTestId("unlock-switch");
}

beforeEach(() => {
  resetLaunches();
});

describe("the account guard with unlock on", () => {
  it("asks for the fingerprint first, and opens the account once it matched", async () => {
    await lockedBeforeLaunch();
    answerNext("success");

    const app = await open("/account/password");

    await waitFor((): void => expect(app.getPathname()).toBe("/account/password"));
    expect(prompts()).toEqual([expect.objectContaining({ promptMessage: "Unlock your account" })]);
    expect(await screen.findByTestId("change-password-currentPassword")).toBeOnTheScreen();
  });

  it("stays on the unlock screen, set to come back, while the prompt is open", async () => {
    await lockedBeforeLaunch();
    jest.spyOn(LocalAuthentication, "authenticateAsync").mockReturnValueOnce(new Promise((): void => undefined));

    const app = await open("/account/passkeys");

    expect(await screen.findByText("Waiting for your fingerprint or face…")).toBeOnTheScreen();
    expect(app.getPathname()).toBe("/auth/unlock");
    expect(app.getSearchParams()).toEqual({ returnTo: "/account/passkeys" });
    expect(screen.getByText("Touch the fingerprint sensor to open your account.")).toBeOnTheScreen();
  });

  it("asks again when the app comes back from the background, and only then", async () => {
    const moveApp = movableApp();
    await lockedBeforeLaunch();
    answerNext("success");
    const app = await open("/account/two-factor");
    await screen.findByText("Set up two-factor");

    await moveApp("background");

    await waitFor((): void => expect(app.getPathname()).toBe("/auth/unlock"));
    expect(app.getSearchParams()).toEqual({ returnTo: "/account/two-factor" });
    // A phone cannot prompt over an app in the background: the prompt waits for the app to come back.
    expect(prompts()).toHaveLength(1);

    answerNext("success");
    await moveApp("active");

    await waitFor((): void => expect(app.getPathname()).toBe("/account/two-factor"));
    expect(await screen.findByText("Set up two-factor")).toBeOnTheScreen();
    expect(prompts()).toHaveLength(2);
  });

  it("stays open while something covers the app for a moment, such as the notification centre", async () => {
    const moveApp = movableApp();
    await lockedBeforeLaunch();
    answerNext("success");
    const app = await open("/account");
    await screen.findByTestId("profile-name");

    await moveApp("inactive");
    await moveApp("active");

    expect(app.getPathname()).toBe("/account");
    expect(prompts()).toHaveLength(1);
  });

  it("does not ask again while the app stays in the foreground", async () => {
    await lockedBeforeLaunch();
    answerNext("success");
    await open("/account");
    await screen.findByTestId("profile-name");

    await act(async (): Promise<void> => router.push("/account/two-factor"));

    expect(await screen.findByText("Set up two-factor")).toBeOnTheScreen();
    expect(prompts()).toHaveLength(1);
  });

  it("shows a spinner while the setting is read", async () => {
    await lockedBeforeLaunch();
    holdSettingRead();

    const app = await open("/account");

    await waitFor((): void => expect(screen.getByLabelText("Loading your account")).toBeOnTheScreen());
    expect(app.getPathname()).toBe("/account");
  });

  it("needs nothing while unlock is off", async () => {
    await signInBeforeLaunch();

    await open("/account");

    expect(await screen.findByTestId("profile-name")).toBeOnTheScreen();
    expect(prompts()).toEqual([]);
  });
});

describe("the unlock screen", () => {
  it("says the prompt was closed, and unlocks when tried again", async () => {
    await lockedBeforeLaunch();
    answerNext("user_cancel", "success");
    const app = await open("/account");

    expect(await screen.findByText(UNLOCK_MESSAGES.cancelled)).toBeOnTheScreen();
    await press("Try again");

    await waitFor((): void => expect(app.getPathname()).toBe("/account"));
    expect(await screen.findByTestId("profile-name")).toBeOnTheScreen();
  });

  it("offers to try again after a mismatch", async () => {
    await lockedBeforeLaunch();
    answerNext("authentication_failed");

    await open("/account");

    expect(await screen.findByText(UNLOCK_MESSAGES.failed)).toBeOnTheScreen();
    expect(screen.getByRole("button", { name: "Try again" })).toBeOnTheScreen();
  });

  it("offers to try again when the prompt breaks down", async () => {
    await lockedBeforeLaunch();
    jest.spyOn(LocalAuthentication, "authenticateAsync").mockRejectedValueOnce(new Error("The sensor stopped answering"));
    answerNext("success");
    const app = await open("/account");

    expect(await screen.findByText(UNLOCK_MESSAGES.failed)).toBeOnTheScreen();
    await press("Try again");

    await waitFor((): void => expect(app.getPathname()).toBe("/account"));
  });

  it("offers to try again when the check of the sensor breaks down", async () => {
    await lockedBeforeLaunch();
    // The screen checks the sensor twice as it opens: for its line of copy, and before the prompt.
    const broken = new Error("The sensor stopped answering");
    jest.spyOn(LocalAuthentication, "hasHardwareAsync").mockRejectedValueOnce(broken).mockRejectedValueOnce(broken);
    answerNext("success");
    const app = await open("/account");

    expect(await screen.findByText(UNLOCK_MESSAGES.failed)).toBeOnTheScreen();
    await press("Try again");

    await waitFor((): void => expect(app.getPathname()).toBe("/account"));
  });

  it("says when the phone has locked the sensor after too many tries", async () => {
    await lockedBeforeLaunch();
    answerNext("lockout");

    await open("/account");

    expect(await screen.findByText(UNLOCK_MESSAGES.lockedOut)).toBeOnTheScreen();
    expect(screen.getByRole("button", { name: "Use your password instead" })).toBeOnTheScreen();
  });

  it("offers only the password when nothing is set up on the phone any more", async () => {
    await lockedBeforeLaunch();
    setHardware({ isEnrolled: false });

    const app = await open("/account");

    expect(await screen.findByText(UNLOCK_MESSAGES.notAvailable)).toBeOnTheScreen();
    expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
    expect(screen.getByText("Use your fingerprint or face to open your account.")).toBeOnTheScreen();
    expect(prompts()).toEqual([]);
    await press("Use your password instead");

    await waitFor((): void => expect(app.getPathname()).toBe("/auth/login"));
    expect(app.getSearchParams()).toEqual({ returnTo: "/account" });
    expect(stored(SESSION_KEY)).toBeUndefined();
    expect(stored(UNLOCK_SETTING_KEY)).toBe("on");
  });

  it("offers only the password when the phone cannot prompt", async () => {
    await lockedBeforeLaunch();
    answerNext("not_available");

    await open("/account");

    expect(await screen.findByText(UNLOCK_MESSAGES.unavailable)).toBeOnTheScreen();
    expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
  });

  it("asks for the face on a phone that unlocks with it", async () => {
    await lockedBeforeLaunch();
    setHardware({ types: [LocalAuthentication.AuthenticationType.FACIAL_RECOGNITION] });

    await open("/account");

    expect(await screen.findByText("Look at your phone to open your account.")).toBeOnTheScreen();
  });

  it("leads back to the rest of the app, which stays open", async () => {
    await lockedBeforeLaunch();
    const app = await open("/account");
    await screen.findByText(UNLOCK_MESSAGES.cancelled);

    await press("Back to the app");

    await waitFor((): void => expect(app.getPathname()).toBe("/"));
  });

  it("sends a signed-out visitor to sign in", async () => {
    const app = await open("/auth/unlock?returnTo=/account");

    await waitFor((): void => expect(app.getPathname()).toBe("/auth/login"));
    expect(app.getSearchParams()).toEqual({ returnTo: "/account" });
  });

  it("goes on at once when unlock is off", async () => {
    await signInBeforeLaunch();

    const app = await open("/auth/unlock?returnTo=/account/password");

    await waitFor((): void => expect(app.getPathname()).toBe("/account/password"));
    expect(prompts()).toEqual([]);
  });

  it("goes home when it was not told where to go", async () => {
    await signInBeforeLaunch();

    const app = await open("/auth/unlock");

    await waitFor((): void => expect(app.getPathname()).toBe("/"));
  });

  it("shows a spinner while the setting is read", async () => {
    await lockedBeforeLaunch();
    holdSettingRead();

    await open("/auth/unlock");

    expect(await screen.findByTestId("unlock-loading")).toBeOnTheScreen();
  });
});

describe("the unlock setting on the account screen", () => {
  it("turns on only after the fingerprint matched, and off again", async () => {
    await signInBeforeLaunch();
    answerNext("success");
    await open("/account");

    expect(await screen.findByRole("switch", { name: "Unlock with your fingerprint" })).not.toBeChecked();
    await fireEvent.press(unlockSwitch());

    expect(await screen.findByText("Unlock is on. The app asks for it when it opens your account.")).toBeOnTheScreen();
    expect(unlockSwitch()).toBeChecked();
    expect(stored(UNLOCK_SETTING_KEY)).toBe("on");
    expect(prompts()).toEqual([expect.objectContaining({ promptMessage: "Confirm it is you to turn on unlock" })]);
    await fireEvent.press(unlockSwitch());

    expect(await screen.findByText("Unlock is off.")).toBeOnTheScreen();
    expect(unlockSwitch()).not.toBeChecked();
    expect(stored(UNLOCK_SETTING_KEY)).toBeUndefined();
  });

  it("stays off when the prompt was closed", async () => {
    await signInBeforeLaunch();
    await open("/account");

    await fireEvent.press(await screen.findByRole("switch", { name: "Unlock with your fingerprint" }));

    expect(await screen.findByText(ENABLE_MESSAGES.cancelled)).toBeOnTheScreen();
    expect(unlockSwitch()).not.toBeChecked();
    expect(stored(UNLOCK_SETTING_KEY)).toBeUndefined();
  });

  it("stays off when the keychain would not keep it", async () => {
    await signInBeforeLaunch();
    answerNext("success");
    await open("/account");
    failNext("set", new Error("The keychain is locked"));

    await fireEvent.press(await screen.findByRole("switch", { name: "Unlock with your fingerprint" }));

    expect(await screen.findByText(ENABLE_MESSAGES.unavailable)).toBeOnTheScreen();
    expect(unlockSwitch()).not.toBeChecked();
  });

  it("is disabled, with the reason, when nothing is set up on the phone", async () => {
    await signInBeforeLaunch();
    setHardware({ isEnrolled: false });
    await open("/account");

    expect(await screen.findByText(UNLOCK_MESSAGES.notAvailable)).toBeOnTheScreen();
    expect(screen.getByRole("switch", { name: "Unlock with your fingerprint or face" })).toBeDisabled();
  });

  it("is disabled, with the reason, on a phone without a sensor", async () => {
    await signInBeforeLaunch();
    setHardware({ hasSensor: false });
    await open("/account");

    expect(await screen.findByText("This phone cannot unlock with a fingerprint or face.")).toBeOnTheScreen();
    expect(unlockSwitch()).toBeDisabled();
  });

  it("is disabled when the check of the sensor breaks down", async () => {
    await signInBeforeLaunch();
    jest.spyOn(LocalAuthentication, "hasHardwareAsync").mockRejectedValue(new Error("The sensor stopped answering"));
    await open("/account");

    expect(await screen.findByText("This phone cannot unlock with a fingerprint or face.")).toBeOnTheScreen();
    expect(unlockSwitch()).toBeDisabled();
  });

  it("says it is checking the phone until the phone has answered", async () => {
    await signInBeforeLaunch();
    jest.spyOn(LocalAuthentication, "hasHardwareAsync").mockReturnValue(new Promise((): void => undefined));
    await open("/account");

    expect(await screen.findByText("Checking what this phone can do…")).toBeOnTheScreen();
    expect(unlockSwitch()).toBeDisabled();
  });

  it("can still be turned off once the phone lost its fingerprints", async () => {
    await lockedBeforeLaunch();
    answerNext("success");
    await open("/account");
    await screen.findByTestId("profile-name");
    setHardware({ isEnrolled: false });

    await fireEvent.press(unlockSwitch());

    expect(await screen.findByText("Unlock is off.")).toBeOnTheScreen();
  });

  it("is turned off by signing out, since someone else may sign in next", async () => {
    await lockedBeforeLaunch();
    answerNext("success");
    const app = await open("/account");
    await screen.findByTestId("profile-name");

    await press("Sign out");

    await waitFor((): void => expect(app.getPathname()).toBe("/auth/login"));
    expect(stored(UNLOCK_SETTING_KEY)).toBeUndefined();
  });
});

describe("the unlock hooks", () => {
  it("count signing in as unlocked, since the password was just typed", async () => {
    store(UNLOCK_SETTING_KEY, "on");
    const { result, runtime } = await renderAuthHook(() => ({ unlock: useUnlock(), commands: useSignInCommands() }));
    await waitFor((): void => expect(result.current.unlock.setting).toBe("on"));
    expect(result.current.unlock.isUnlocked).toBe(false);

    await act(async (): Promise<void> => {
      await result.current.commands.signIn({ email: "alex@example.com", password: TEST_PASSWORD });
    });

    expect(result.current.unlock.isUnlocked).toBe(true);
    expect(runtime.session.getSnapshot().status).toBe("signedIn");
  });

  it("leave the launch locked after a sign-in that needs another step", async () => {
    store(UNLOCK_SETTING_KEY, "on");
    const { result } = await renderAuthHook(() => ({ unlock: useUnlock(), commands: useSignInCommands() }));

    await act(async (): Promise<void> => {
      await result.current.commands.signIn({ email: "alex@example.com", password: "not the password" });
    });

    expect(result.current.unlock.isUnlocked).toBe(false);
  });

  it("do not prompt a phone that cannot", async () => {
    setHardware({ hasSensor: false });
    const { result } = await renderAuthHook(useUnlockCommands);

    expect(await result.current.unlock()).toBe("notAvailable");
    expect(prompts()).toEqual([]);
  });

  it("drop an answer about the phone that comes after the screen has gone", async () => {
    let answer = (_value: boolean): void => undefined;
    jest.spyOn(LocalAuthentication, "hasHardwareAsync").mockReturnValueOnce(
      new Promise<boolean>((resolve): void => {
        answer = resolve;
      }),
    );
    const { result, unmount } = await renderAuthHook(useBiometricAvailability);

    await unmount();
    await act(async (): Promise<void> => answer(true));

    expect(result.current).toBeNull();
  });

  it("drop a failed check of the phone that comes after the screen has gone", async () => {
    let fail = (_error: Error): void => undefined;
    jest.spyOn(LocalAuthentication, "hasHardwareAsync").mockReturnValueOnce(
      new Promise<boolean>((_resolve, reject): void => {
        fail = reject;
      }),
    );
    const { result, unmount } = await renderAuthHook(useBiometricAvailability);

    await unmount();
    await act(async (): Promise<void> => fail(new Error("The sensor stopped answering")));

    expect(result.current).toBeNull();
  });
});
