import type { Email, Session } from "@repo/contracts";

import { AuthUnavailableError } from "../outcomes";
import { unavailableMessage } from "./messages";

/** The fields an outcome can point at, so that its message appears beside the right one. */
export type AuthField = "code" | "currentPassword" | "password";

/**
 * What a screen does after an auth command, whatever the gateway answered. Every app maps these to its own navigation,
 * so the decision is made once.
 */
export type AuthStep =
  /** Signed in: go to the page the person came for, or the app's home. */
  | { readonly kind: "go"; readonly session: Session }
  /** Ask for a code; `challenge` goes with it to the two-factor page. */
  | { readonly kind: "twoFactor"; readonly challenge: string }
  /** The address must be verified first: the verify-email page, which can send the link again. */
  | { readonly kind: "verifyEmail"; readonly email: Email; readonly message: string }
  /** An email may be on its way: say so, in place of the form. */
  | { readonly kind: "checkEmail"; readonly email: Email; readonly message: string }
  /** Back to the sign-in page, with a message on it. */
  | { readonly kind: "signIn"; readonly message: string }
  /** The link that led here is no longer valid: say so, and offer to ask for a new one. */
  | { readonly kind: "linkExpired"; readonly message: string }
  /** Leave the app for a provider's own sign-in page. */
  | { readonly kind: "redirect"; readonly url: string }
  /** Stay on the form, keep what was typed, and show the message beside `field`, or above the form without one. */
  | { readonly kind: "error"; readonly message: string; readonly field?: AuthField };

/**
 * Runs a command and turns a server that cannot be reached into an `error` step, so the form keeps what was typed and
 * can be sent again. Any other exception is a bug and is not caught.
 */
export async function stepOrUnavailable<TStep extends { readonly kind: string }>(
  command: () => Promise<TStep>,
): Promise<TStep | { readonly kind: "error"; readonly message: string }> {
  try {
    return await command();
  } catch (error) {
    if (error instanceof AuthUnavailableError) return { kind: "error", message: unavailableMessage(error) };
    throw error;
  }
}
