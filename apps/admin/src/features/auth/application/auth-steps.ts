// Where each step of signing in leads. The shared commands answer with an `AuthStep`; this decides which admin page comes
// next, and with what in its address, so that every screen follows a step the same way. It answers with a place
// (`AuthPlace`), and the feature's hooks/use-follow-step.ts moves there with the router, so this layer knows no router.
import { AUTH_MESSAGES, type AuthStep } from "@repo/auth";

import { pageAfterSignIn, SIGN_IN_PATH, withReturnTo } from "./access";

export type { AuthStep };

/** The auth pages a step can lead to. */
export const AUTH_PAGES = {
  signIn: SIGN_IN_PATH,
  twoFactor: "/auth/2fa",
  forgotPassword: "/auth/forgot-password",
  resetPassword: "/auth/reset-password",
  magicLink: "/auth/magic-link",
  acceptInvite: "/auth/accept-invite",
};

/** Where a step leads. */
export type AuthPlace =
  /**
   * A page of this app, opened in place of the current one, so that going back does not return to a form that is done
   * with. `notice` is a message for the page to show, which the sign-in page does.
   */
  | { readonly kind: "page"; readonly href: string; readonly notice?: string }
  /** Another site, such as a provider's own sign-in page. */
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
 * they go there, or to the dashboard, where the guards send an account without the admin role on to the no-access page.
 * The admin app verifies no addresses, since admins are invited, so an unverified one is told so on the sign-in page.
 * `checkEmail` leads to `emailSentPage` when there is one, such as the magic-link page after "Email me a link"; without
 * one it stays, as `linkExpired` does: each page that can get them shows them its own way.
 */
export function placeAfter(step: AuthStep, returnTo: string | undefined, emailSentPage?: string): AuthPlace {
  switch (step.kind) {
    case "go":
      return { kind: "page", href: pageAfterSignIn(returnTo) };
    case "twoFactor":
      return { kind: "page", href: hrefOf(AUTH_PAGES.twoFactor, { challenge: step.challenge, returnTo }) };
    case "verifyEmail":
    case "signIn":
      return { kind: "page", href: hrefOf(AUTH_PAGES.signIn, { returnTo }), notice: step.message };
    case "redirect":
      return { kind: "site", url: step.url };
    case "checkEmail":
      return emailSentPage === undefined ? STAY : { kind: "page", href: hrefOf(emailSentPage, { email: step.email, returnTo }) };
    case "linkExpired":
    case "error":
      return STAY;
  }
}

/** What the magic-link page says once a link is on its way to `email`, the same whether or not it has an account. */
export function magicLinkSentMessage(email: string): string {
  return AUTH_MESSAGES.magicLinkSent(email);
}

/** What a page opened from a link that has no token says: the same as for a link that has expired. */
export function linkExpiredMessage(): string {
  return AUTH_MESSAGES.linkExpired;
}

/** What the forgot-password page says once a reset link is on its way to `email`, account or not. */
export function passwordResetSentMessage(email: string): string {
  return AUTH_MESSAGES.passwordResetSent(email);
}

/** What the accept-invitation page says of an invitation that no longer works. */
export function inviteExpiredMessage(): string {
  return AUTH_MESSAGES.inviteExpired;
}

/**
 * A step handler for a page opened from a link: an expired link goes to `onExpired`, for the page to show in place of
 * its form, and every other step to `follow`.
 */
export function unlessExpired(onExpired: (message: string) => void, follow: (step: AuthStep) => void): (step: AuthStep) => void {
  return (step: AuthStep): void => {
    if (step.kind === "linkExpired") onExpired(step.message);
    else follow(step);
  };
}

/**
 * Where "Stay signed in as …" leads on a page that opens an emailed sign-in link: the link is left unopened, and the
 * visitor goes on to the page they came for, or the home page. Someone without the admin role is then told so by that
 * page's guard.
 */
export function placeAfterStaying(returnTo: string | undefined): AuthPlace {
  return { kind: "page", href: pageAfterSignIn(returnTo) };
}

/**
 * Where someone goes whose session ended: to sign in, with `message`, such as "You are signed out.", and `returnTo` to
 * come back to, kept only when it is a safe admin page.
 */
export function signInAgain(message: string, returnTo?: string): AuthPlace {
  return { kind: "page", href: withReturnTo(SIGN_IN_PATH, returnTo), notice: message };
}
