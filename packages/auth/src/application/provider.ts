import type { AuthProvider } from "@repo/contracts";

import type { SignInGateway } from "../ports/sign-in-gateway";
import { type AuthStep, stepOrUnavailable } from "./auth-step";
import { AUTH_MESSAGES } from "./messages";
import { stepAfterSignIn } from "./sign-in";

/** Longer than any provider's authorization URL; a longer one is not a link a provider issued. */
const REDIRECT_MAX_LENGTH = 2048;
/** `https://`, a host, then a path, query or hash, with no white space anywhere. The scheme may be in capitals. */
const HTTPS_URL = /^https:\/\/[^\s/?#\\]+(?:[/?#]\S*)?$/iu;
/** Control characters, which a URL parser drops or rewrites, so that what is checked is not what is opened. */
const CONTROL_CHARACTER = /\p{Cc}/u;

/**
 * Whether a provider's redirect can be followed. The app hands the URL to `location.assign` or `Linking.openURL`, where
 * a `javascript:` or `data:` URL would run in the app's own origin, so only an https page is accepted. The check is a
 * pattern rather than `new URL`, which not every phone runtime implements fully.
 */
function isSafeRedirect(url: string): boolean {
  return url.length <= REDIRECT_MAX_LENGTH && HTTPS_URL.test(url) && !CONTROL_CHARACTER.test(url);
}

/**
 * Signs in with Google, Apple and the rest. A real provider answers with a page to go to first, which is followed only
 * when it is an https page; anything else is refused with a plain message, as is an account linked to none here.
 */
export async function signInWithProvider(
  gateway: Pick<SignInGateway, "signInWithProvider">,
  provider: AuthProvider,
): Promise<AuthStep> {
  return stepOrUnavailable(async (): Promise<AuthStep> => {
    const outcome = await gateway.signInWithProvider(provider);
    if (outcome.kind === "notLinked") return { kind: "error", message: AUTH_MESSAGES.providerNotLinked };
    if (outcome.kind !== "redirect") return stepAfterSignIn(outcome);
    return isSafeRedirect(outcome.url)
      ? { kind: "redirect", url: outcome.url }
      : { kind: "error", message: AUTH_MESSAGES.providerUnavailable };
  });
}
