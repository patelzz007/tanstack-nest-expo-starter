// Where the auth and account screens live, and where a person goes after signing in. The paths are the web's, plus the
// phone's unlock screen, so that a link such as mobile://auth/login opens the same screen (D7).
import { safeReturnTo } from "@repo/auth";

/** The app's home, where a person goes after signing in when no page asked for it. */
export const HOME_PATH = "/";

/** The screens under /auth. All but `unlock` are for a person who is not signed in. */
export const AUTH_PATHS = {
  login: "/auth/login",
  register: "/auth/register",
  forgotPassword: "/auth/forgot-password",
  resetPassword: "/auth/reset-password",
  verifyEmail: "/auth/verify-email",
  magicLink: "/auth/magic-link",
  twoFactor: "/auth/2fa",
  /** Asks a signed-in person for their fingerprint or face before the account screens. */
  unlock: "/auth/unlock",
} satisfies Record<string, string>;

/** The account screens, which need a session. */
export const ACCOUNT_PATHS = {
  profile: "/account",
  password: "/account/password",
  twoFactor: "/account/two-factor",
  passkeys: "/account/passkeys",
} satisfies Record<string, string>;

/**
 * Where to go once signed in: `returnTo` when it is a safe path of this app (`ReturnToSchema` refuses other sites,
 * schemes and the auth screens themselves), and the home otherwise. A `returnTo` comes from a link that anyone can
 * write, so it is never used unchecked.
 */
export function returnToOrHome(returnTo: string | undefined): string {
  return safeReturnTo(returnTo) ?? HOME_PATH;
}

/** A screen to open, with the page to come back to afterwards. */
export interface ReturnToTarget {
  readonly pathname: string;
  readonly params: { readonly returnTo: string };
}

/** The sign-in screen, set to come back to `pathname`, the protected screen that sent the person there. */
export function signInFor(pathname: string): ReturnToTarget {
  return { pathname: AUTH_PATHS.login, params: { returnTo: returnToOrHome(pathname) } };
}

/** The unlock screen, set to come back to `pathname` once the fingerprint or face matched. */
export function unlockFor(pathname: string): ReturnToTarget {
  return { pathname: AUTH_PATHS.unlock, params: { returnTo: returnToOrHome(pathname) } };
}
