// The auth screens as a person uses them: the app's real routes opened at an address, with the mock gateway answering
// after its 400 ms (Expo Router's test renderer runs fake timers, which `findBy` and `waitFor` move on).

import { DEMO_PASSWORD } from "@repo/auth/mock";
import { act, fireEvent, screen, waitFor } from "@testing-library/react-native";
import { renderRouter } from "expo-router/testing-library";
import type { ReactElement } from "react";
import { Text, TextInput } from "react-native";

import { useSignInCommands } from "../../src/features/auth/application/auth-commands";
import { renderAuthHook } from "./auth-harness";

export { DEMO_PASSWORD };

/** A password every rule accepts. */
export const STRONG_PASSWORD = "A-new-password-that-is-long-9";

/** The app, opened at an address. */
export interface OpenedApp {
  readonly pathname: () => string;
  /** The search params of the screen shown. */
  readonly params: () => Readonly<Record<string, string | string[] | undefined>>;
}

/** The auth screens later commits build; until then, stand-ins. */
export const AUTH_STAND_INS: readonly string[] = [
  "auth/register",
  "auth/forgot-password",
  "auth/reset-password",
  "auth/verify-email",
  "auth/magic-link",
  "auth/2fa",
];

/** A screen that stands in for one the app does not have yet, named by its route ("auth/2fa"). */
function standIn(route: string): () => ReactElement {
  return function StandIn(): ReactElement {
    return <Text>{`Stand-in for ${route}`}</Text>;
  };
}

/**
 * Opens the app's real routes at `url`, and waits until the stored session has been read. `standIns` names routes to
 * replace with a placeholder, for a screen that leads to one that is not built yet.
 */
export async function openAt(url: string, standIns: readonly string[] = []): Promise<OpenedApp> {
  const overrides = Object.fromEntries(standIns.map((route: string) => [route, standIn(route)]));
  const router = await renderRouter({ appDir: "./src/app", overrides }, { initialUrl: url });
  const app: OpenedApp = { pathname: (): string => router.getPathname(), params: () => router.getSearchParams() };
  await waitFor((): void => expect(screen.queryByTestId("auth-loading")).toBeNull());
  return app;
}

/** Signs `email` in on this phone before the app opens, as an earlier launch would have. */
export async function signedInAlready(email = "alex@example.com"): Promise<void> {
  const { result, runtime } = await renderAuthHook(useSignInCommands);
  await act(async (): Promise<void> => void (await result.current.signIn({ email, password: DEMO_PASSWORD })));
  expect(await runtime.gateway.getSession()).not.toBeNull();
  await screen.unmount();
}

/** Types into the field labelled `label`. */
export async function type(label: string, text: string): Promise<void> {
  await fireEvent.changeText(screen.getByLabelText(label), text);
}

/** Presses the button or link named `name`. */
export async function press(name: string): Promise<void> {
  await fireEvent.press(screen.getByRole(/^(button|link)$/u, { name }));
}

/** The test IDs of the inputs focused since the last call, in order: the form moves focus with `focus()`. */
export function focusedInputs(): readonly (string | undefined)[] {
  const focus = jest.mocked(TextInput.prototype.focus);
  const ids = focus.mock.contexts.map((input: { readonly props?: { readonly testID?: string } }) => input.props?.testID);
  focus.mockClear();
  return ids;
}

/** Waits until the app shows `pathname`. */
export async function landsOn(app: OpenedApp, pathname: string): Promise<void> {
  await waitFor((): void => expect(app.pathname()).toBe(pathname));
}
