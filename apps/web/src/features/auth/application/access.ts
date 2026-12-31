// Who may open which page of the web app, and where a visitor goes who may not. The routes apply these decisions in
// their `beforeLoad`, which runs on the server and again in the browser; this file decides and knows no router. The API
// will decide what a session may do (#33): this only keeps a signed-out visitor from a page that would fail for them.
import { safeReturnTo } from "@repo/auth";
import type { Session } from "@repo/contracts";

/** `open` to anyone; `signedIn` needs a session; `signedOut` is for visitors without one, such as the sign-in page. */
export type PageAccess = "open" | "signedIn" | "signedOut";

/** Where a signed-in visitor goes who has nowhere else to be. */
export const HOME_PATH = "/";

/**
 * Every page of the app, and who may open it. A test walks the router's pages and checks each against this table, so a
 * page that is missing here, or guarded otherwise, fails CI.
 */
export const PAGE_ACCESS: ReadonlyMap<string, PageAccess> = new Map<string, PageAccess>([
  // Left open for now; its design is a later discussion (#26).
  ["/", "open"],
  ["/todos", "signedIn"],
  ["/account", "signedIn"],
  ["/account/security", "signedIn"],
  // The placeholders the sign-up form links to.
  ["/terms", "open"],
  ["/privacy", "open"],
  // Leads to signing in.
  ["/auth", "signedOut"],
  ["/auth/login", "signedOut"],
  ["/auth/register", "signedOut"],
  ["/auth/forgot-password", "signedOut"],
  ["/auth/2fa", "signedOut"],
  // Opened from an email: the link proves who it is for, signed in or not.
  ["/auth/reset-password", "open"],
  ["/auth/verify-email", "open"],
  ["/auth/magic-link", "open"],
]);

/** Send the visitor to sign in, and back to `returnTo` afterwards when there is one. */
export interface SignInDecision {
  readonly kind: "signIn";
  readonly returnTo?: string;
}

/** What a route does with a visitor. */
export type AccessDecision =
  /** Show the page. */
  | { readonly kind: "stay" }
  | SignInDecision
  /** Send the visitor on to `href`, a path on this site. */
  | { readonly kind: "leave"; readonly href: string };

const STAY: AccessDecision = { kind: "stay" };

/**
 * Where to go once signed in: `returnTo` when it is a safe path on this site, and the home page otherwise. A
 * `returnTo` comes from an address anyone can write, so it is never followed unchecked.
 */
export function destinationAfterSignIn(returnTo: string | undefined): string {
  return safeReturnTo(returnTo) ?? HOME_PATH;
}

/**
 * For a page that needs a session. `href` is the address the visitor asked for, path and search, to come back to after
 * signing in; one that would not be safe to follow is left out.
 */
export function decideSignedInPage(session: Session | null, href: string): AccessDecision {
  return session === null ? signInFrom(href) : STAY;
}

/** Signing in from the page at `href`, to come back to it afterwards when that is safe. */
export function signInFrom(href: string): SignInDecision {
  const returnTo = safeReturnTo(href);

  return returnTo === undefined ? { kind: "signIn" } : { kind: "signIn", returnTo };
}

/**
 * For a page only signed-out visitors need, such as signing in or registering. Someone already signed in goes on to
 * where they were headed, as after signing in.
 */
export function decideSignedOutPage(session: Session | null, returnTo: string | undefined): AccessDecision {
  return session === null ? STAY : { kind: "leave", href: destinationAfterSignIn(returnTo) };
}
