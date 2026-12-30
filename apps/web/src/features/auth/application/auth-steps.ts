// Where each step of signing in leads. The shared commands answer with an `AuthStep`; this decides which page of the app
// comes next, and with what in its address, so that every route follows a step the same way. It goes through a
// navigator port that the routes fill with the router, so this layer knows no router.
import type { AuthStep } from "@repo/auth";
import type { Email } from "@repo/contracts";
import { useCallback } from "react";

import { destinationAfterSignIn } from "./access";

/** The auth pages a step can lead to. */
export const AUTH_PAGES = {
  signIn: "/auth/login",
  twoFactor: "/auth/2fa",
  verifyEmail: "/auth/verify-email",
  magicLink: "/auth/magic-link",
};

/** What a step leaves for the page it opens, kept out of the address. */
export interface PageNote {
  /** A message to show, such as "Your password is changed" or which address an email went to. */
  readonly notice?: string;
  /** The name typed in when registering, for the demo's verification link. */
  readonly name?: string;
}

/** How a step moves the visitor: the routes fill it with the router, a test with spies. */
export interface AuthNavigator {
  /**
   * Opens a page of this app in place of the current one, so that going back does not return to a form that is done
   * with, leaving `note` for it.
   */
  readonly open: (href: string, note?: PageNote) => void;
  /** Leaves for another site, such as a provider's own sign-in page. */
  readonly leave: (url: string) => void;
}

/** Where a step leads. */
export type AuthPlace =
  | { readonly kind: "page"; readonly href: string; readonly note?: PageNote }
  | { readonly kind: "site"; readonly url: string }
  /** The page that ran the command shows the step itself: an error, an email sent, a link that expired. */
  | { readonly kind: "stay" };

const STAY: AuthPlace = { kind: "stay" };

/** `path` with `params` as its search, leaving out the ones without a value. */
export function hrefOf(path: string, params: Readonly<Record<string, string | undefined>>): string {
  const search = new URLSearchParams();
  for (const [name, value] of Object.entries(params)) if (value !== undefined) search.set(name, value);
  const query = search.toString();

  return query === "" ? path : `${path}?${query}`;
}

/**
 * Where `step` leads, carrying `returnTo` along so that the visitor still ends up on the page they came for. Signed in,
 * they go there, or home. `checkEmail` leads to `emailSentPage` when there is one, such as the magic-link page after
 * "Email me a link"; without one it stays, as `linkExpired` does: each page that can get them shows them its own way.
 */
export function placeAfter(step: AuthStep, returnTo: string | undefined, emailSentPage?: string): AuthPlace {
  switch (step.kind) {
    case "go":
      return { kind: "page", href: destinationAfterSignIn(returnTo) };
    case "twoFactor":
      return { kind: "page", href: hrefOf(AUTH_PAGES.twoFactor, { challenge: step.challenge, returnTo }) };
    case "verifyEmail":
      return {
        kind: "page",
        href: hrefOf(AUTH_PAGES.verifyEmail, { email: step.email, returnTo }),
        note: { notice: step.message },
      };
    case "signIn":
      return { kind: "page", href: hrefOf(AUTH_PAGES.signIn, { returnTo }), note: { notice: step.message } };
    case "redirect":
      return { kind: "site", url: step.url };
    case "checkEmail":
      return emailSentPage === undefined
        ? STAY
        : { kind: "page", href: hrefOf(emailSentPage, { email: step.email, returnTo }), note: { notice: step.message } };
    case "linkExpired":
    case "error":
      return STAY;
  }
}

/** Moves the visitor to `place` through `navigator`. */
export function goTo(navigator: AuthNavigator, place: AuthPlace): void {
  if (place.kind === "page") navigator.open(place.href, place.note);
  else if (place.kind === "site") navigator.leave(place.url);
}

/**
 * A function that follows each step a form hands on, for the forms' `onNextStep`, as `placeAfter` says. It stays the same
 * between renders.
 */
export function useFollowStep(
  navigator: AuthNavigator,
  returnTo: string | undefined,
  emailSentPage?: string,
): (step: AuthStep) => void {
  return useCallback(
    (step: AuthStep): void => goTo(navigator, placeAfter(step, returnTo, emailSentPage)),
    [navigator, returnTo, emailSentPage],
  );
}

/** An email on its way, as a step reports it. */
export interface EmailSentStep {
  readonly email: Email;
  readonly message: string;
}

/**
 * A step handler for a page that says in place that an email is on its way: `onSent` takes that step, and every other
 * step goes on through `otherwise`.
 */
export function whenEmailSent(
  onSent: (sent: EmailSentStep) => void,
  otherwise: (step: AuthStep) => void,
): (step: AuthStep) => void {
  return (step: AuthStep): void => {
    if (step.kind === "checkEmail") onSent({ email: step.email, message: step.message });
    else otherwise(step);
  };
}

/**
 * A step handler for a page of an emailed link that says in place that the link no longer works: `onExpired` takes its
 * message, and every other step goes on through `otherwise`.
 */
export function whenLinkExpired(
  onExpired: (message: string) => void,
  otherwise: (step: AuthStep) => void,
): (step: AuthStep) => void {
  return (step: AuthStep): void => {
    if (step.kind === "linkExpired") onExpired(step.message);
    else otherwise(step);
  };
}

/** Where someone goes who stays signed in rather than open an emailed link: on to `returnTo`, or home. */
export function placeAfterStaying(returnTo: string | undefined): AuthPlace {
  return { kind: "page", href: destinationAfterSignIn(returnTo) };
}
