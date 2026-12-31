// Where each step of signing in leads. The shared commands answer with an `AuthStep`; this decides which page of the app
// comes next, and with what in its address, so that every screen follows a step the same way. It answers with a place
// (`AuthPlace`), and the feature's hooks/use-follow-step.ts moves there with the router, so this layer knows no router.
import type { AuthStep } from "@repo/auth";
import type { Email } from "@repo/contracts";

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

/**
 * Where an account page sends someone whose session ended: to sign in, with `message`, such as "You are signed out on
 * every device", and `returnTo` to come back to when the session ended under the page rather than on purpose.
 */
export function signInAgain(message: string, returnTo?: string): AuthPlace {
  return { kind: "page", href: hrefOf(AUTH_PAGES.signIn, { returnTo }), note: { notice: message } };
}
