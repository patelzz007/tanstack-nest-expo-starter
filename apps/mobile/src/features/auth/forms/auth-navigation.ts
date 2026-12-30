// Where the auth screens go: the one place that turns an `AuthStep` into Expo Router's navigation. Every screen hands it
// the steps its forms answer with, and the page to come back to (`returnTo`) travels with each move between the auth
// screens, so that signing in after a two-factor code or an emailed link still lands where the person was going.
import { useRouter } from "expo-router";
import { useMemo } from "react";
import { Linking } from "react-native";

import { AUTH_PATHS, HOME_PATH, returnToOrHome } from "../application/access";
import type { NextStep } from "./auth-command";

/** Values for a screen's address, beside `returnTo`. */
export type AuthScreenParams = Readonly<Record<string, string>>;

/** The moves an auth screen can make. */
export interface AuthNavigation {
  /** Where the person goes once signed in: their `returnTo` when it is safe, the home otherwise. */
  readonly destination: string;
  /** Leaves the auth screens for `destination`, with none of them left to go back to. */
  readonly leave: () => void;
  /** Opens another auth screen on top of this one: back returns here. */
  readonly open: (pathname: string, params: AuthScreenParams) => void;
  /** Swaps this screen for another, such as sign-in for register: back does not return here. */
  readonly swap: (pathname: string, params?: AuthScreenParams) => void;
  /**
   * Follows a step the way every screen does: signed in leaves, a code or an address to verify opens its screen, a sent
   * link opens the "check your email" screen, a provider opens its own page, and a step that sends the person back to
   * sign in swaps to the sign-in screen. A screen that shows a step in place (a sent reset link, an expired link)
   * handles that step itself before it hands the rest here.
   */
  readonly follow: (step: NextStep) => void;
}

/** The navigation of a screen that was opened with `returnTo`. */
export function useAuthNavigation(returnTo: string | undefined): AuthNavigation {
  const router = useRouter();

  return useMemo((): AuthNavigation => {
    const destination = returnToOrHome(returnTo);
    /** The params with `returnTo` beside them, unless it leads home anyway. */
    const carry = (params: AuthScreenParams): AuthScreenParams =>
      destination === HOME_PATH ? params : { ...params, returnTo: destination };

    const leave = (): void => router.dismissTo(destination);
    const open = (pathname: string, params: AuthScreenParams): void => router.push({ pathname, params: carry(params) });
    const swap = (pathname: string, params: AuthScreenParams = {}): void => router.replace({ pathname, params: carry(params) });

    const follow = (step: NextStep): void => {
      switch (step.kind) {
        case "go":
          leave();
          return;
        case "twoFactor":
          open(AUTH_PATHS.twoFactor, { challenge: step.challenge });
          return;
        case "verifyEmail":
          open(AUTH_PATHS.verifyEmail, { email: step.email });
          return;
        case "checkEmail":
          open(AUTH_PATHS.magicLink, { email: step.email });
          return;
        case "redirect":
          // The provider's page opens in the browser, which comes back through the app's link once #37 wires it.
          void Linking.openURL(step.url);
          return;
        case "signIn":
        case "linkExpired":
          swap(AUTH_PATHS.login);
          return;
      }
    };

    return { destination, leave, open, swap, follow };
  }, [returnTo, router]);
}
